# Guide du dépôt

## Structure

- `apps/web` contient le frontend React et TanStack Start. Les routes sont dans `apps/web/src/routes/`. Laisser TanStack Router générer `apps/web/src/routeTree.gen.ts`.
- `packages/backend/convex` contient le schéma, les fonctions et l’authentification Convex. Modifier le schéma dans `schema.ts` et les fonctions dans leurs modules. Utiliser l’API générée depuis le frontend et laisser Convex gérer le dossier `_generated/`.
- `packages/config` fournit la configuration TypeScript partagée. `packages/env` valide les variables du frontend.

## Stack et interface

- Utiliser TanStack Start pour les routes et le rendu de l’application, et Convex pour les données et les opérations du backend.
- Utiliser Bun pour installer les dépendances et lancer les scripts du monorepo, qui s’appuie sur les workspaces Bun et Turborepo. Utiliser Vite pour le serveur de développement et la compilation de `apps/web`.
- Privilégier les classes utilitaires Tailwind CSS et les tokens du thème existant dans `apps/web/src/index.css` pour les styles.
- Privilégier les composants shadcn/ui. Réutiliser les composants de `apps/web/src/components/ui/` et consulter le catalogue shadcn/ui lorsqu’il manque un composant adapté. Utiliser la configuration `apps/web/components.json` pour l’ajouter.

## Organisation du code

- **Garder les fichiers courts.** Dès qu’un fichier devient trop long pour être lu et maintenu facilement, le découper en modules cohérents, chacun avec une responsabilité claire.
- Extraire des sous-composants quand cela rend le code plus facile à lire et à comprendre. Les rendre réutilisables lorsque plusieurs fonctionnalités en ont besoin.
- Regrouper les composants et les fichiers associés par fonctionnalité. Ajouter un sous-dossier lorsqu’il clarifie le rôle des fichiers ou aide à les retrouver.
- Avant de créer une fonction utilitaire, chercher dans tout le dépôt si une fonction couvre déjà le même besoin ou un besoin proche. La réutiliser ou l’adapter si elle convient. Regrouper les utilitaires dans le même dossier au sein de chaque workspace, par exemple `apps/web/src/lib` pour le frontend.

## Commandes

- `bun install` installe les dépendances du monorepo. La version déclarée est Bun `1.3.0`.
- `bun run dev` lance le frontend et le backend depuis la racine. `bun run dev:web` et `bun run dev:server` les lancent séparément. Le [README](README.md) décrit la première configuration de Convex avec `bun run dev:setup`.
- `bun run build` compile le projet. Si le backend Convex est modifié, vérifier ses types avec `bunx --bun tsc --project packages/backend/convex/tsconfig.json --noEmit` depuis la racine.

## Configuration locale

Les chemins de `.worktreeinclude` désignent les fichiers de configuration locale à copier dans les worktrees gérés par Codex. Ces fichiers sont ignorés par Git. Renseigner `VITE_CONVEX_URL` et `VITE_CONVEX_SITE_URL` dans `apps/web/.env` en suivant le README. Configurer les secrets du backend sur le déploiement Convex concerné. Les variables du frontend préfixées par `VITE_` sont accessibles dans le navigateur.
