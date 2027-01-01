# Fonctionnement du catalogue et de la recherche

[← Documentation de Trame](../../README.md#documentation)

Pour utiliser les filtres de **Découvrir**, consultez [le guide de lecture](../guides/lecture.md). Pour initialiser les index d’un déploiement existant, suivez les [migrations Convex](migrations.md).

## Visibilité des séries et des créateurs

Une série ou un créateur doit avoir au moins un chapitre public pour figurer dans les résultats. Les publications, les imports et les changements de visibilité actualisent les index et le titre du dernier chapitre public du créateur dans la même transaction.

Lorsqu’un créateur modifie son nom dans les paramètres de son compte, Better Auth synchronise le nom public et sa forme normalisée dans la même transaction. Le changement s’applique sans nouvelle publication et conserve les liens vers le profil.

## Recherche par tags

La recherche principale propose les cinq tags les plus utilisés à l’ouverture, puis les tags correspondant à la saisie. Elle utilise les mêmes totaux sans filtre que l’annuaire et le sitemap via `comicSeries:tagCounts`. Dès la première pastille, elle s’abonne à `comicSeries:tagCombinations`. Tant que la barre reste ouverte avec une sélection, le navigateur recalcule les tags associés et leurs compteurs à partir des mêmes groupes. La saisie libre continue de chercher les séries, les chapitres et les créateurs dans tout le catalogue.

## Tris et plages de chapitres ou de pages

Une série accepte les tags distincts de la [liste commune](../../packages/backend/series-tags.ts). Le catalogue conserve une entrée par tag et une sans tag pour les six tris. Convex utilise les index de statut, de chapitres et de pages quand le tri le permet. Pour les autres tris, il peut parcourir plusieurs lignes du catalogue avant de remplir une page. Il vérifie le format, le statut, le nombre de pages et de chapitres sur ces lignes avant de charger les fiches et de vérifier les tags restants.

Pour une plage de chapitres triée par date, la requête commence par vérifier quelques lignes de l’index des chapitres. Si les résultats sont nombreux, elle parcourt aussi le classement chronologique. Chaque date écartée fait avancer la recherche par chapitres. Dès que la page est remplie ou que tous les candidats sont connus, la lecture du classement s’arrête. Les séries de même longueur sont déjà classées par date dans l’index des chapitres, ce qui permet de fusionner les groupes à la demande. Les deux parcours utilisent le même curseur de date, y compris en cas d’égalité. Les plages de pages triées par date utilisent le même mécanisme avec les index de pages. Quand les deux filtres sont actifs, la requête avance dans les deux index. Elle peut ainsi s’arrêter dès que le critère le plus restrictif donne tous ses candidats.

## Compteurs des filtres

Le [panneau des filtres](../guides/lecture.md#filtrer-les-séries) indique le nombre de séries publiques par tag dans les résultats courants. Les créateurs gardent accès à toute la liste des tags.

Si la première page des séries récentes sans filtre contient tout le catalogue, Découvrir garde cet abonnement et filtre les cartes, les nouveautés et les compteurs dans le navigateur. Pour un catalogue paginé, Convex continue à chercher les cartes. Le panneau s’abonne à `comicSeries:tagCombinations` par pages de 256 groupes indépendantes des filtres. Une fois toutes les pages reçues, le navigateur refait les calculs à chaque sélection.

La table `seriesTagCombinations` regroupe les séries publiques par ensemble de tags, format, statut, nombre de chapitres publics et total de pages. Chaque série avec des tags contribue à un seul groupe. Un changement de ces critères actualise les groupes concernés dans la même transaction, y compris à la publication d’un chapitre. Les vues et les mentions « J’aime » ne modifient pas ces compteurs. Si chaque série a une combinaison différente, le premier chargement peut comporter autant de groupes que de séries, sans les titres, résumés, identifiants ni couvertures.

## Annuaire des collections

Les [descriptions des tags](../../apps/web/src/lib/seo/tag-descriptions) sont classées par catégorie. Chaque texte apparaît sous le titre de la page, dans les métadonnées de référencement et de partage et dans les données structurées. Lors de l’ajout d’un tag, rédiger une description originale de 165 caractères au maximum pour éviter sa troncature.

Après [initialisation des compteurs](migrations.md#totaux-des-tags), l’annuaire lit le nombre de séries par tag dans un document de `tagTotals`. Toute modification des tags ou de la visibilité d’une série met à jour ces nombres dans la même transaction.

### Classement des tags populaires

Le classement populaire attribue les lectures publiques des sept derniers jours à chacun des tags actuels de la série. La première visite de `/tags` lit les compteurs des séries actives par lots de 512 et enregistre le classement complet dans un document de `weeklyTagCache`. Ce résultat, même vide, est partagé pendant six heures à compter de la fin du calcul. Les visites suivantes ne prolongent pas cette durée. Seule la première visite après expiration relance le calcul. Le survol du lien, une nouvelle lecture et son expiration sept jours plus tard ne modifient pas le cache.

Un verrou réserve le calcul à une seule visite. Les autres visiteurs attendent jusqu’à environ trois secondes avant de recevoir le dernier classement disponible. Si le calcul échoue, l’annuaire conserve le dernier résultat et la visite suivante peut réessayer. En cas d’interruption brutale, le verrou expire après une minute. Les compteurs de séries restent indépendants de ce délai.

Chaque paire identifiant de tag et compteur occupe huit octets dans les deux tables. La clé des tags et le format binaire sont persistants. Toute modification de ces règles ou tout renommage de tag en base nécessite une migration des totaux et une invalidation du cache.

## Statistiques de lecture et classement des créateurs

Chaque nouvelle vue est dédupliquée par navigateur et par chapitre sur 24 heures. Convex la retire du total hebdomadaire après sept jours à partir du seul identifiant du chapitre. Passer un chapitre en privé retire ses vues des deux classements. Le remettre en ligne rétablit les vues qui entrent encore dans chaque période.

Déployer le schéma et les fonctions Convex avant le nouveau lecteur. Le nettoyage existant `comicViews.clearExpired` supprime les clés de visite après 24 heures et conserve 90 jours de compteurs quotidiens. L’historique quotidien commence à la première vue mesurée. Aucune migration ne peut reconstituer les dates des vues antérieures à partir des anciens totaux.

Pour initialiser les totaux à partir des vues existantes, consultez la [reprise du classement des créateurs](migrations.md#initialiser-le-classement-des-créateurs).
