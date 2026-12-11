# Easy Comics

## Structure du projet

- Utiliser Bun pour les dépendances et les scripts. Le monorepo utilise les workspaces Bun et Turborepo.
- Le frontend `apps/web` utilise React, TanStack Start, Vite et Tailwind CSS. Les routes sont dans `apps/web/src/routes/`. Laisser TanStack Router générer `apps/web/src/routeTree.gen.ts`.
- Le backend Convex est dans `packages/backend/convex/`. Modifier le schéma dans `schema.ts` et les fonctions dans leurs modules. Utiliser l’API générée depuis le frontend et laisser Convex gérer le dossier `_generated/`.
- La validation des variables d’environnement du frontend est dans `packages/env`. La configuration TypeScript commune est dans `packages/config`.

## Composants d’interface

- Privilégier les composants shadcn/ui lorsqu’ils répondent au besoin. Réutiliser d’abord ceux de `apps/web/src/components/ui/`.
- Pour ajouter un composant shadcn/ui, utiliser la configuration `apps/web/components.json` et suivre les conventions Tailwind et les styles de `apps/web/src/index.css`.

## Développement local

- Depuis la racine, installer les dépendances avec `bun install` et lancer l’ensemble avec `bun run dev`. Les commandes `bun run dev:web` et `bun run dev:server` lancent chaque partie séparément.
- Pour le premier démarrage, configurer Convex avec `bun run dev:setup`, puis renseigner `VITE_CONVEX_URL` et `VITE_CONVEX_SITE_URL` dans `apps/web/.env` en suivant le README. Garder les fichiers d’environnement locaux hors de Git.
- Vérifier la compilation avec `bun run build` depuis la racine.
