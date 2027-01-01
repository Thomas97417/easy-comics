# Fichiers et avatars avec Cloudflare R2

[← Documentation de Trame](../../README.md#documentation)

L’application stocke ses fichiers dans un bucket R2 privé. Le [Worker Cloudflare](../../packages/backend/storage/worker.ts) gère les transferts. La [configuration Wrangler](../../packages/backend/storage/wrangler.jsonc) cible le développement. Utiliser un bucket, un Worker et une clé distincts par environnement.

## Configurer le Worker et Convex

Sur une installation existante, vérifiez les [anciennes références de fichiers](#anciennes-installations) avant de déployer le schéma.

1. Créer le bucket privé dans la juridiction choisie et configurer les liaisons `FILES` (R2) et `IMAGES` (Cloudflare Images) dans Wrangler. Depuis `packages/backend/storage`, déployer le Worker avec `bunx wrangler deploy`.
2. Créer un secret aléatoire dédié d’au moins 32 caractères. Utiliser `bunx wrangler secret put FILES_SECRET` et saisir le secret à l’invite. Le Worker refuse les accès tant que la clé manque.
3. Depuis `packages/backend`, enregistrer le même secret avec `bunx --bun convex env set FILES_SECRET` et l’origine HTTPS du Worker avec `bunx --bun convex env set FILES_URL`. Ces deux variables restent côté serveur. Déployer Convex avant le frontend.
4. Vérifier la connexion avec `bunx --bun convex run files/check:connection`. La commande crée une petite archive de test, vérifie ses accès, son empreinte et la lecture du manifeste avec et sans taille annoncée, puis la supprime. Tous les résultats doivent être vrais.

Si R2 est indisponible, les envois échouent. Les requêtes de données et les traitements côté serveur, notamment l’IA, peuvent encore consommer de l’egress Convex.

## Transferts et durée des liens

Convex conserve les métadonnées dans `r2Files` et vérifie le propriétaire avant de signer un téléchargement privé de cinq minutes. Le navigateur envoie directement les fichiers à Cloudflare avec une URL de quinze minutes liée au contenu. Les réservations abandonnées expirent après une heure. Les liens publics restent valables six à sept jours. Le navigateur peut garder une image publique jusqu’à 24 heures, dans la limite de la validité du lien.

## Classement du bucket

| Préfixe | Contenu |
|---|---|
| `projects/{ownerId}/{projectId}/` | Archives privées et révisions du projet |
| `publications/{publicationId}/` | Pages et couverture du chapitre |
| `publications/series/{seriesId}/` | Couverture indépendante d’une série importée |
| `thumbnails/projects/` | Miniatures privées de l’atelier |
| `thumbnails/catalog/{id}/` | Miniatures WebP des chapitres et séries |
| `agent/{ownerId}/` | Images envoyées à l’agent et rendus générés |
| `avatars/` | Photos de profil et miniatures associées |
| `uploads/{ownerId}/` | Envois génériques de l’ancien composant R2 |

Déployer le Worker avant le backend. Pour un nouvel objet dont le projet ou le chapitre n’a pas encore d’identifiant, l’envoi passe par `staging/`. À la création de l’entité, le Worker copie le flux dans R2 et vérifie la taille, le type et l’empreinte SHA-256. Pendant la copie, les liens signés peuvent encore lire la source. Une fois la destination vérifiée, le backend conserve le même identifiant `r2Files` et programme le retrait de la source après expiration de l’URL d’envoi. Les sauvegardes suivantes ciblent directement le dossier final.

Une publication programmée peut utiliser `staging/` jusqu’à sa parution. Éviter les purges globales de ce préfixe. Si les tentatives automatiques échouent, une ligne `r2Files` ayant encore une `destination` peut être retraitée avec `bunx --bun convex run files/organize:move '{"id":"<id r2Files>"}'` depuis `packages/backend`. Le fichier `redirects/legacy` sert temporairement aux liens signés avant le reclassement.

## Sauvegarde des projets et historique

Si seul le titre change, **Mes créations** et l’atelier enregistrent une nouvelle révision dans Convex en conservant l’archive R2 et la miniature privée. L’historique permet de retrouver le titre précédent. Le titre du brouillon ou de la version consultée prévaut sur celui de l’archive jusqu’à la prochaine sauvegarde complète.

Lors d’une sauvegarde complète, le navigateur envoie l’archive à R2 et indique à Convex la longueur du manifeste JSON en octets. Convex demande au Worker les quatre octets d’en-tête et le manifeste dans une seule lecture. Si le client omet la longueur, Convex lit d’abord l’en-tête. Le serveur compare la longueur réelle à celle reçue, limite le manifeste à 2 Mio et vérifie que la taille des images déclarées correspond au reste de l’archive. La validation ne transfère aucune des images du brouillon à Convex.

Les aperçus, les comparaisons, les miniatures privées et la publication réutilisent une copie IndexedDB synchronisée du même compte, du même projet et de la même archive. Après un renommage, `archiveRevision` indique depuis quelle révision les pages sont inchangées. En l’absence de copie compatible, le navigateur télécharge l’archive depuis R2. Les retouches locales non synchronisées restent accessibles dans l’atelier.

Déployer le schéma, les index et les fonctions Convex avant le frontend. Chaque nouvelle version conserve sa source et son rendu dans le stockage. Les anciennes publications sont intégrées à l’historique à la demande. Lorsque la source ne peut plus être identifiée, la restauration récupère uniquement les images, dans les limites du format du projet.

## Cache des images publiques

Le [cache des images publiques](../../packages/backend/storage/publicImages.ts) utilise l’[API Cache de Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/cache/). Le Worker vérifie la signature, la méthode et l’expiration à chaque requête. Seuls les `GET` complets des pages, couvertures, miniatures du catalogue et avatars publics peuvent partager une copie par objet R2 pendant une heure dans chaque centre de données. Le renouvellement quotidien du lien réutilise cette copie. Lors d’une suppression, le Worker retire la copie du centre qui traite la requête. Les copies des autres centres et celles des navigateurs peuvent subsister jusqu’à leur expiration.

Pour vérifier le cache, observer l’en-tête `X-Trame-Cache` dans l’onglet Réseau du navigateur, cache navigateur désactivé. Un premier `GET` sur une image absente du cache renvoie `MISS`. Une nouvelle lecture depuis le même centre renvoie `HIT` après la mise en cache. Les liens privés, les aperçus, les lectures partielles et les requêtes `HEAD` contournent le cache partagé (`BYPASS`). Le contrôle de signature précède ce cache, y compris pour les liens déjà utilisés.

## Cache des images de l’agent

Les aperçus, les téléchargements et l’insertion dans une planche partagent le [cache des images de l’agent](../../apps/web/src/lib/comic/agent/image-cache.ts). TanStack Query garde chaque fichier en mémoire dans l’onglet pendant dix minutes après sa dernière utilisation. Au-delà de 32 Mio de fichiers inactifs, les plus anciens sont retirés en premier. La déconnexion et le changement de compte ou de session vident ce cache et annulent les transferts en cours. Les images déjà intégrées aux brouillons restent dans les projets.

## Miniatures du catalogue et de la recherche

Déployer le Worker de fichiers avec les liaisons `FILES` et `IMAGES` avant les fonctions Convex. À la publication et à l’import, Convex envoie une requête signée au Worker. Celui-ci lit la couverture dans R2, utilise Cloudflare Images pour générer les formats manquants et les écrit en WebP dans R2. Seules les métadonnées reviennent à Convex. Ces opérations consomment des transformations Images.

Les cartes du catalogue utilisent le format de 720 × 1 440 px maximum, adapté aux écrans haute densité. La recherche utilise le format de 160 × 224 px maximum. Les proportions sont conservées sans agrandir les petites images. Une série et un chapitre qui partagent la même couverture réutilisent les deux fichiers. Le carrousel, les fiches détaillées et le lecteur gardent les originaux.

Lors d’une republication, une couverture de même taille et de même empreinte SHA-256 conserve ses miniatures. En cas de remplacement, la mutation vérifie les deux formats dans les index des chapitres et des séries avant de retirer une ancienne miniature de `thumbnails/catalog/`. Seule la perte de la dernière référence déclenche la suppression de l’objet R2 après validation de la transaction. Les couvertures originales et l’historique sont conservés.

Les avatars de recherche sont des WebP carrés de 112 pixels. Ils sont générés à la première publication et à chaque changement de photo, à partir des envois sur Trame ou des photos Google et GitHub. Le navigateur peut afficher directement les autres URL de profil, sauf celles du stockage de fichiers Convex. Les profils sans photo gardent leur initiale.

Pour créer les formats manquants sur un déploiement existant, suivez la [procédure de migration des miniatures](migrations.md#miniatures-du-catalogue-et-des-créateurs).

## Anciennes installations

Le [schéma des fichiers](../../packages/backend/convex/files/model.ts) accepte uniquement les identifiants de `r2Files`. Avant de déployer ce schéma sur un environnement existant, vérifier les références des projets, des versions, des publications programmées, des chapitres, des séries, des avatars de recherche et des fichiers de l’agent. Toute référence à `_storage` doit avoir été migrée ou retirée, même si Convex Storage est vide. Le déploiement ne transfère aucun fichier automatiquement.

Les variables `R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID` et `R2_SECRET_ACCESS_KEY` du composant historique restent utiles aux installations qui ont déjà des avatars S3.
