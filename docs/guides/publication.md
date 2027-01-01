# Enregistrer, publier et restaurer un chapitre

[← Documentation de Trame](../../README.md#documentation)

L’atelier conserve d’abord le brouillon dans le navigateur. Pour le retrouver sur plusieurs appareils ou le publier, connectez-vous à Trame. Si vous hébergez l’application, configurez le [stockage Cloudflare R2](../technique/stockage.md).

## Retrouver un brouillon

Sur l’accueil, **Mes créations récentes** affiche les trois derniers projets actifs par date de sauvegarde. Sélectionnez une création pour la rouvrir dans l’atelier ou cliquez sur **Tout voir** pour accéder à la liste complète.

**Mes créations** reste accessible sans compte. Les brouillons marqués **Sur cet appareil** restent dans ce navigateur. Après connexion, le filtre **Emplacement** permet de les distinguer des projets **Sur mon compte**.

## Enregistrer un projet

Ouvrez le brouillon dans l’atelier et choisissez **Enregistrer sur mon compte** pour activer la synchronisation. Après huit secondes sans modification, l’atelier enregistre vos changements. Le statut sous le titre indique ce qui est enregistré et ce qui est en ligne.

### Transférer un brouillon avec un fichier `.comic`

Dans le menu **⋯** du projet, **Exporter → Projet modifiable (.comic)** enregistre les pages, les calques, les images, le scénario et les réglages de lecture. **Ouvrir un projet → Importer .comic** crée un brouillon local indépendant de la série et du compte d’origine. La limite est de 100 pages et 80 Mio. L’historique, les conversations et les publications restent sur le compte.

### Dupliquer, archiver ou supprimer un projet

- Dans **Mes créations**, ouvrez le menu **⋯** du projet pour dupliquer le dernier brouillon enregistré sur le compte, archiver le projet ou le déplacer vers la corbeille. Une copie démarre en privé. Une archive conserve la visibilité du chapitre. Annulez toute sortie programmée avant l’archivage.
- La corbeille retire le chapitre du catalogue et annule sa programmation. La restauration conserve le chapitre hors ligne. La suppression définitive retire aussi les versions, les conversations du projet et les commentaires du chapitre. Les fiches partagées de la série restent disponibles. Il n’y a pas de vidage automatique.
- Pour dupliquer, archiver ou déplacer un brouillon local, ouvrez **Ouvrir un projet → Brouillons → Gérer les brouillons de cet appareil** dans l’atelier. Fermez l’onglet du brouillon avant de le déplacer. Dans **Mes créations**, les dossiers **Archives** et **Corbeille** permettent aussi de le restaurer sur cet appareil.

## Préparer la série

Dans le menu de la série, **Modifier la série** donne accès au titre, au résumé, aux tags, au statut, au rythme de parution et à la couverture. **Revenir au chapitre** rétablit la couverture automatique. Le format de lecture peut changer tant que la série n’a ni chapitre, ni brouillon enregistré, ni sortie programmée. Les notes restent privées.

La publication des planches reprend le sens de lecture et **Première page seule**. Pour un ancien chapitre dont le brouillon correspond à la version publique, choisissez **Synchroniser la lecture** dans le menu du projet. Si le brouillon a changé, vérifiez les pages avant de publier les modifications.

Pour les séries à défilement vertical, consultez aussi [Créer et publier un webtoon](atelier.md#créer-et-publier-un-webtoon).

## Publier un chapitre

1. Dans l’atelier, choisissez **Publier** pour enregistrer les dernières modifications et ouvrir la confirmation. Depuis **Mes créations**, le menu **⋯ → Publier** utilise la version déjà enregistrée sur le compte.
2. Vérifiez la série et le **Titre du chapitre**. À la première publication, Trame propose le nom du brouillon. Lors d’une mise à jour, Trame reprend le titre public. Le titre du chapitre reste indépendant du titre de la série et du nom du brouillon.
3. Confirmez avec **Publier le chapitre**. Une sortie programmée conserve le titre choisi au moment de la programmation.

Dans **Mes créations**, le menu **⋯** permet aussi de publier les modifications, de gérer une sortie programmée, de retirer un chapitre ou de le remettre en ligne.

### Suivre plusieurs envois

Pendant l’envoi, choisissez **Réduire** pour continuer à naviguer et ajouter d’autres chapitres à la file. Une série marquée **En création** peut déjà recevoir la suite. Le panneau **Publications** affiche les étapes et donne accès aux chapitres publiés. Les envois se font un par un.

En cas d’échec, les chapitres suivants de la même série attendent une reprise avec **Réessayer** ou le retrait du chapitre en échec. Les autres séries continuent. Gardez l’onglet ouvert sans le recharger jusqu’à la fin des envois.

## Corriger un chapitre ou restaurer une version

Chaque publication crée une version numérotée. Pour corriger un chapitre, rouvrez le projet et choisissez **Publier les modifications** dans l’atelier.

Si la correction se trouve dans un autre brouillon, ouvrez-le, choisissez **Publier**, sélectionnez la série puis **Corriger un chapitre existant**. Vérifiez le chapitre cible avant de remplacer son brouillon. Le numéro du chapitre, son lien, les commentaires et les statistiques restent les mêmes. Cochez la case pour prévenir les abonnés de la correction.

Pour comparer une version au brouillon ou la restaurer, ouvrez **⋯ → Historique des versions** sur le chapitre ou le projet dans la barre latérale. La restauration et le remplacement conservent le brouillon précédent. La publication en ligne et les sorties programmées restent inchangées.

## Consulter le tableau de bord des créateurs

Dans **Mes créations → Tableau de bord**, le créateur connecté retrouve les statistiques de ses chapitres en ligne sur 7, 30 ou 90 jours, journée UTC en cours incluse. Le classement par vues propose aussi les totaux depuis la publication.

- Une image chargée et visible ouvre une lecture par chapitre et par navigateur sur 24 heures, pour les invités comme pour les membres. Les anciens lecteurs qui transmettent uniquement une vue restent exclus des taux de progression.
- La fin de lecture correspond au bas de la dernière image affiché à l’écran. Le taux de passage mesure, parmi les lectures terminées avec une suite disponible, celles qui ont ouvert le chapitre public suivant dans cette même fenêtre de 24 heures.
- Pour chaque lecture inachevée, le nettoyage horaire comptabilise un arrêt sur la page ou la tranche de webtoon la plus avancée atteinte en 24 heures. Les résultats restent attribués au jour de début. Les positions correspondent à la version lue.
- Les nouveaux abonnés sont les comptes qui ont commencé à suivre le profil pendant la période et qui le suivent toujours.

## Modération et fermeture du compte

Les auteurs peuvent modifier et supprimer leurs nouveaux commentaires. Les commentaires historiques sans identifiant restent signalables et modérables. Le nom affiché ne permet pas d’attribuer un message à un compte.

Dans **Paramètres → Modération**, chaque créateur peut classer les signalements de ses chapitres ou retirer un commentaire. Le blocage masque les commentaires du membre pour la personne qui le bloque et lui interdit de commenter ses chapitres. La même rubrique permet de le débloquer.

Dans **Paramètres → Profil → Supprimer le compte**, les trois catégories de contenus sont conservées par défaut. Cochez celles à retirer. La fermeture fait perdre l’accès aux projets privés. Les publications conservées restent dans leur état de visibilité. La suppression des publications inclut les séries et les discussions de leurs chapitres. Les brouillons uniquement locaux restent sur l’appareil.
