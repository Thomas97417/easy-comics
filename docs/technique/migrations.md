# Mettre à jour un déploiement Convex existant

[← Documentation de Trame](../../README.md#documentation)

**Sur une base vide, aucune reprise de données n’est nécessaire.** Pour installer Trame, suivez le [premier démarrage](../../README.md#installation-et-premier-démarrage).

Avant toute opération, vérifiez `CONVEX_DEPLOYMENT` dans `packages/backend/.env.local`. Exécutez les commandes depuis `packages/backend` sur le déploiement concerné.

## Ordre de déploiement

1. Vérifiez les [références des anciens fichiers](stockage.md#anciennes-installations) et déployez le [Worker de fichiers](stockage.md#configurer-le-worker-et-convex) avec les liaisons `FILES` et `IMAGES` si vous utilisez R2.
2. Déployez le schéma, les index et les fonctions Convex.
3. Effectuez les reprises correspondant aux données présentes. Attendez la fin des lots du catalogue avant de déployer le frontend.

### Compatibilité des projets et des suivis

Les projets et les séries existants sans indicateur `webtoon` restent au format planches. Si le catalogue de séries n’a jamais été initialisé, suivre la [procédure de préparation des tris et filtres](#tris-et-filtres-de-découvrir).

Les anciens suivis conservent leur cœur, leur date et leurs alertes. Le lecteur peut ensuite retirer son cœur ou arrêter le suivi séparément, sans migration manuelle.

## Rattacher les anciennes BD aux séries

Après la mise à jour des fonctions Convex sur un déploiement qui contient des BD indépendantes, lancer cette commande depuis `packages/backend`.

```bash
bunx --bun convex run comics/migrateSeries:linkStandaloneChapters
```

Relancer la commande tant que `hasMore` vaut `true`. Chaque passage traite jusqu’à 32 BD et conserve leurs dates, leurs liens et leurs interactions.

## Tris et filtres de Découvrir

### Catalogue des séries

Sur chaque déploiement qui contient déjà des séries, lancer cette commande depuis `packages/backend` après la mise à jour des fonctions Convex et avant de publier le frontend. **La relancer une fois pour les filtres par statut et nombre de chapitres, même si les tags ont déjà été indexés.**

```bash
bunx --bun convex run comicSeries:backfillCatalog
```

La commande met à jour le catalogue et les compteurs par lots de 32 séries publiques, sans doublons, et programme automatiquement la suite. Les anciens genres reconnus sont aussi indexés comme tags. Pendant la reprise, les compteurs peuvent nécessiter la lecture des séries publiées. Les publications, les changements de visibilité, de statut ou de tags, les lectures et les suivis actualisent ensuite les classements dans la même transaction.

### Nombre de pages et tags populaires

Pour activer le filtre par pages et les tags populaires sur des données existantes, attendre la fin de la reprise du catalogue, puis lancer **une fois** cette commande depuis `packages/backend`, même si les tags ont déjà été indexés.

```bash
bunx --bun convex run comicTags:backfill
```

Elle traite les publications par lots de 32, programme les lots suivants et marque les chapitres traités pour éviter tout double comptage. Attendre la fin des lots avant de publier le frontend. Cette opération lit les publications existantes et initialise les totaux de pages et de lectures récentes des séries. Les changements de visibilité et les nouvelles publications mettent ensuite ces totaux à jour au fil de l’eau.

### Totaux des tags

Pour accélérer l’annuaire sur un déploiement qui possède déjà des compteurs de tags ou de lectures, exécuter une fois la commande suivante depuis `packages/backend` après la mise à jour des fonctions Convex. Si les deux reprises précédentes sont déjà terminées, seule cette commande est nécessaire.

```bash
bunx --bun convex run comicTags:backfillTotals
```

La commande additionne les effectifs des groupes de tags par lots de 128, programme la suite automatiquement et peut être relancée sans doublon. Elle conserve les compteurs de séries déjà calculés et retire les anciens totaux de popularité répartis sur 16 documents. Elle ne relit ni les séries ni les chapitres et laisse intactes les lectures. Pendant la reprise, l’annuaire continue à compter les séries à partir du catalogue.

### Réparer les associations manquantes

Pour réparer uniquement les liens manquants vers les compteurs sur un catalogue à jour, la commande suivante traite jusqu’à 64 séries par transaction et programme automatiquement la suite. Elle ne met pas à niveau les groupes déjà associés à une série.

```bash
bunx --bun convex run comicSeries:backfillTagCombinations
```

## Indexer les titres, les noms et la visibilité pour la recherche

Après la mise à jour des fonctions Convex, lancer une fois cette commande depuis `packages/backend` sur chaque déploiement qui contient déjà des séries, des chapitres ou des créateurs.

```bash
bunx --bun convex run comicSearch:backfill
```

Si les titres des chapitres sont déjà indexés pour la recherche sans accents, cette variante limite la reprise aux séries et aux créateurs.

```bash
bunx --bun convex run comicSearch:backfill '{"skipPublications":true}'
```

La reprise se poursuit automatiquement par lots de 32 et peut être relancée. Elle normalise les titres et les noms dans `searchText` et initialise `isSearchable`. Les séries et les créateurs existants apparaissent dans la recherche à mesure que leurs lots sont traités.

## Miniatures du catalogue et des créateurs

Vérifiez au préalable la [configuration de Cloudflare Images](stockage.md#miniatures-du-catalogue-et-de-la-recherche). La génération des miniatures consomme des transformations Images.

### Couvertures

Pour un catalogue existant, y compris si les miniatures de recherche ont déjà été générées, déployer le schéma et les fonctions Convex puis lancer la commande suivante depuis `packages/backend` sur le déploiement concerné.

```bash
bunx --bun convex run comics/thumbnailWorker:backfill
```

Le premier lot lance automatiquement les suivants, par groupes de 16 chapitres puis de 16 séries. La commande peut être relancée, seuls les formats manquants sont générés. Les cartes affichent la couverture d’origine en attendant leur miniature.

### Avatars

Pour les créateurs déjà inscrits, lancer également depuis `packages/backend` la commande suivante. Elle traite les profils par lots de 16 et ignore ceux qui ont déjà une miniature.

```bash
bunx --bun convex run comics/avatars:backfill
```

## Initialiser le classement des créateurs

Sur un déploiement qui possède déjà des compteurs de vues, lancer une fois cette commande depuis `packages/backend` après la mise à jour des fonctions Convex.

```bash
bunx --bun convex run comicViews:backfillCreatorViews
```

La reprise traite les compteurs par lots et peut être relancée sans doubler les vues. Le classement général additionne les vues des chapitres publics. Le classement des sept derniers jours récupère uniquement les lectures encore datées au moment de la reprise, soit environ 24 heures d’historique.
