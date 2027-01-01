# Découvrir des séries et retrouver ses lectures

[← Documentation de Trame](../../README.md#documentation)

Dans **Découvrir**, choisissez **Derniers chapitres**, **Séries** ou **Créateurs**. La barre de recherche accepte un titre, le nom d’un créateur ou des tags.

![Le catalogue de séries de Trame et le panneau de filtres par tags](../images/decouvrir.png)

## Filtrer les séries

Dans **Découvrir → Séries → Filtres**, choisissez un statut et indiquez un minimum ou un maximum de chapitres ou de pages. Cliquez sur **Appliquer** pour valider l’ensemble.

- Les deux bornes sont incluses. Pour chercher des séries de trois chapitres exactement, saisissez 3 dans les deux champs.
- Une série sans statut est considérée comme en cours.
- Le nombre de pages correspond aux planches des chapitres publics. Ce filtre exclut les webtoons, dont les séquences ne correspondent pas à des pages.

Vous pouvez partager l’adresse obtenue. Les paramètres `statut`, `minChapitres`, `maxChapitres`, `minPages` et `maxPages` conservent la sélection.

### Inclure ou exclure des tags

Dans **Filtrer par tags**, cliquez une fois pour inclure un tag, deux fois pour l’exclure et trois fois pour annuler. Une série doit porter tous les tags inclus.

Le nombre à côté de chaque tag tient compte des autres filtres, y compris les exclusions. Sur mobile, il suit la sélection avant validation. Les tags gardent leur place dans chaque catégorie, par nombre total de séries publiques.

Dans la barre de recherche, chaque tag apparaît sous forme de pastille. Cliquez sur la croix pour le retirer. Quand le champ est vide, **Retour arrière** retire la dernière pastille. La flèche ou **Entrée** ouvre les résultats dans **Découvrir**.

### Saisir une recherche avancée

Cette recherche trouve les séries d’action et d’aventure en cours avec au moins un chapitre et cinq pages. Elle exclut les séries portant le tag « Horreur ».

```text
tag:Action tag:Aventure -tag:Horreur statut:"En cours" chapitres:>=1 pages:>=5
```

Entourez de guillemets les tags de plusieurs mots. Les comparaisons acceptent `<`, `<=`, `=`, `>=` et `>`. Appuyez sur **Espace** après une commande complète pour la transformer en pastille. Le navigateur interprète les filtres avant validation.

## Parcourir les collections par tag

La page **Collections** (`/tags`) regroupe les séries publiques par tag. Vous pouvez l’ouvrir depuis le panneau **Filtrer par tags**, la recherche à côté de **Tags les plus utilisés** ou le pied de page.

Chaque tag utilisé possède une page dédiée, par exemple `/tags/action`, référencée dans le sitemap. Les tags inconnus ou sans série publique renvoient une erreur 404.

## Retrouver ses lectures

Après connexion, ouvrez **Ma bibliothèque** (`/bibliotheque`) depuis le menu du compte. Vous pouvez filtrer les BD et les webtoons, passer de la liste à la grille et créer des collections privées.

| Onglet | Contenu |
| --- | --- |
| **En cours** | Reprenez la lecture à la page enregistrée. Cet onglet s’ouvre par défaut. |
| **Terminées** | Vous avez fini le dernier chapitre public. Une nouvelle parution remet la série dans **En cours**. |
| **Nouveautés** | Retrouvez les chapitres publiés depuis votre première lecture ou le début du suivi. Ouvrir un chapitre le retire de la liste. Marquer une notification comme lue le laisse en place. |
| **Historique** | Retrouvez la dernière lecture de chaque chapitre. Pour les lectures antérieures à cette fonctionnalité, seul le dernier marque-page de chaque série est disponible. |

Sur la fiche d’une série ou à la fin d’un chapitre, ouvrez **Bibliothèque** pour cocher **À lire plus tard**, **Favoris** ou plusieurs **Collections** privées. Ouvrir un nouveau chapitre retire la série de la liste d’attente. Supprimer une collection préserve les séries et les autres classements.

## Recevoir les alertes par e-mail

**J’aime** ajoute un cœur au compteur de la série. **Suivre** active les notifications de parution dans Trame. Les favoris restent privés et indépendants de ces deux actions.

Pour recevoir aussi un e-mail, activez la cloche de la série suivie. Les alertes sont envoyées aux adresses vérifiées lors de la parution d’un nouveau chapitre.

**Notifications → Séries suivies** regroupe les séries et leurs cloches. Le raccourci des paramètres et le lien **Gérer mes alertes** des e-mails ouvrent cet onglet. L’interrupteur général suspend ou reprend les envois sans perdre la sélection. Arrêter de suivre une série efface son alerte.

Si vous hébergez Trame, consultez la [configuration de Resend](../technique/configuration.md#alertes-de-nouveaux-chapitres).
