# Développer et dépanner Trame

[← Documentation de Trame](../../README.md#documentation)

Pour une nouvelle installation, suivez le [premier démarrage](../../README.md#installation-et-premier-démarrage). Une fois le projet configuré, lancez `bun run dev` à la racine du dépôt. Redémarrez le frontend après toute modification de `apps/web/.env`.

## Structure du projet

Le monorepo utilise les workspaces Bun et Turborepo.

| Dossier | Rôle |
| --- | --- |
| [`apps/web`](../../apps/web) | Frontend React et TanStack Start, compilé par Vite. L’interface utilise Tailwind CSS et shadcn/ui. |
| [`packages/backend/convex`](../../packages/backend/convex) | Schéma, fonctions Convex et authentification Better Auth |
| [`packages/backend/storage`](../../packages/backend/storage) | Worker Cloudflare pour les fichiers et les images |
| [`packages/config`](../../packages/config) | Configuration TypeScript partagée |
| [`packages/env`](../../packages/env) | Validation des variables du frontend |

## Commandes utiles

Lancez ces commandes depuis la racine du dépôt.

| Commande | Description |
| --- | --- |
| `bun install` | Installer les dépendances du monorepo |
| `bun run dev:setup` | Configurer le projet Convex lors de la première installation |
| `bun run dev` | Lancer le frontend et le backend en développement |
| `bun run dev:web` | Lancer uniquement le frontend |
| `bun run dev:server` | Lancer uniquement le backend Convex en développement |
| `bun run build` | Construire l’application pour la production |
| `bun test` | Lancer les tests du monorepo |
| `bun test packages/backend` | Tester le backend sans déploiement distant |
| `bunx --bun tsc --project packages/backend/convex/tsconfig.json --noEmit` | Vérifier les types du backend |

Les exemples utilisent `bunx --bun` pour exécuter la CLI Convex avec Bun. Les commandes `convex env` et `convex run` se lancent depuis `packages/backend`.

## Essayer les projets de démonstration

Pour tester l’atelier sans publier, utilisez **Exemples** ou ouvrez les projets du dépôt en suivant les guides de [La Baleine de 6 h 12](../../output/atelier/Lire-et-modifier.md) et de [Ligne Zéro](../../output/ligne-zero/README.md).

### Importer les trois séries de démonstration en développement

Cet import publie des chapitres. Il nécessite un déploiement de développement (`CONVEX_DEPLOYMENT` commençant par `dev:`), un compte Trame et le [stockage R2](stockage.md).

Depuis `packages/backend`, lancez `bun collection/render-webtoons.ts` et ouvrez le lien local affiché. Le navigateur produit les couvertures et les chapitres avec les polices et le rendu de l’atelier. Remplacez `<dossier>` par le chemin temporaire indiqué dans le terminal.

```sh
bun collection/import.ts --check --webtoons "<dossier>"
bun collection/import.ts "<ID Better Auth>" "<nom du compte>" --webtoons "<dossier>"
```

La première commande contrôle les fichiers sans les envoyer. La seconde vérifie le compte et crée trois séries avec une publication publique et un projet modifiable par chapitre. Sur un compte qui possède déjà les trois séries, elle ajoute uniquement les suites manquantes, dans l’ordre des chapitres. Elle refuse les numéros déjà pris et les séries attribuées à un autre compte. Les anciennes adresses `/webtoons/$slug` redirigent vers le lecteur commun `/publications/$publicationId`.

## Dépannage

### La CLI Convex ne prend pas en compte la saisie

Utilisez un terminal interactif. Dans l’interface de Turborepo, sélectionnez la tâche et appuyez sur `i`. Vous pouvez aussi lancer `bun run dev:setup` directement depuis `packages/backend`.

### Vite utilise un autre port

Si le port 3001 est occupé, Vite affiche l’adresse retenue dans le terminal. Ouvrez cette adresse et vérifiez que `SITE_URL` et `BETTER_AUTH_URL` sur le déploiement Convex correspondent à cette origine. Conservez le secret existant.

### « A provided trusted origin is invalid »

Vérifiez `SITE_URL` sur le déploiement Convex utilisé par l’application. Pour un serveur local sur le port 3001, exécutez les commandes suivantes à la racine du dépôt.

```bash
cd packages/backend
bunx --bun convex env get SITE_URL
bunx --bun convex env set SITE_URL http://localhost:3001
cd ../..
```

Rafraîchissez ensuite l’application à l’adresse `http://localhost:3001`.

### « Object is missing the required field from » lors de l’inscription

L’expéditeur transmis à l’action d’envoi provient de `EMAIL_FROM`. Vérifiez que cette variable est renseignée [sur Convex](configuration.md#envoi-des-e-mails-avec-resend), ainsi que `RESEND_API_KEY`. Le champ `from` doit rester obligatoire.

Si le compte existe déjà, demandez un nouvel e-mail de vérification sur `/verify-email` après avoir corrigé la configuration.

### « Could not find a declaration file for module react/jsx-runtime »

Le backend utilise du JSX pour les e-mails. Il déclare donc `@types/react` dans ses dépendances de développement. Relancez `bun install` à la racine si ces types ne sont pas installés.

Vérifiez les types du backend à la racine du dépôt avec cette commande.

```bash
bunx --bun tsc --project packages/backend/convex/tsconfig.json --noEmit
```

## Ressources

- [Convex et Better Auth avec TanStack Start](https://labs.convex.dev/better-auth/framework-guides/tanstack-start)
- [Variables d’environnement Convex](https://docs.convex.dev/production/environment-variables)
