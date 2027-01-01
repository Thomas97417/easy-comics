# Trame

Trame est un atelier de création et de lecture de BD, mangas, comics et webtoons dans le navigateur.

Écrivez votre scénario, importez vos dessins et placez les bulles. L’agent IA peut aussi vous aider à découper une scène ou à l’illustrer. Vous pouvez exporter vos planches en PDF sans compte.

Avec un compte, publiez une série chapitre par chapitre, suivez vos auteurs préférés et retrouvez vos lectures dans votre bibliothèque.

| Composer une planche | Découvrir des séries |
| :---: | :---: |
| [![Une bulle de La Cité d’Apex sélectionnée entre la liste des calques et les réglages du dialogue](docs/images/atelier.png)](docs/images/atelier.png) | [![Le Phare en fuite à la une du catalogue, avec les couvertures des séries et les filtres par genre](docs/images/decouvrir.png)](docs/images/decouvrir.png) |

## Installation et premier démarrage

Le démarrage avec Convex Cloud nécessite [Bun](https://bun.sh/) (version `1.3.0` dans le dépôt), Node.js 22.12 ou plus récent, OpenSSL et un [compte Convex](https://dashboard.convex.dev/).

### 1. Installer le projet

```bash
git clone https://github.com/Thomas97417/easy-comics.git
cd easy-comics
bun install
bun run dev:setup
```

Si Turborepo affiche **Interact**, appuyez sur `i` pour répondre aux questions. Connectez-vous à Convex, créez un projet pour Trame et choisissez un déploiement de développement dans le cloud. Convex écrit sa configuration dans `packages/backend/.env.local`.

### 2. Relier le frontend à Convex

Créez `apps/web/.env`. Remplacez les deux URL d’exemple par les valeurs de `CONVEX_URL` et `CONVEX_SITE_URL` du fichier précédent. Gardez le préfixe `VITE_` dans ce nouveau fichier.

```dotenv
VITE_CONVEX_URL=https://votre-deploiement.convex.cloud
VITE_CONVEX_SITE_URL=https://votre-deploiement.convex.site
```

### 3. Configurer l’authentification

Depuis la racine du dépôt, définissez ces variables **sur le déploiement Convex**. Générez le secret une seule fois et conservez-le côté serveur. Les variables `VITE_` sont accessibles dans le navigateur.

```bash
cd packages/backend
bunx --bun convex env set SITE_URL http://localhost:3001
bunx --bun convex env set BETTER_AUTH_URL http://localhost:3001
bunx --bun convex env set BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
cd ../..
```

### 4. Lancer Trame

```bash
bun run dev
```

Cette commande lance le frontend et le backend Convex. Elle suffit pour les démarrages suivants.

Rendez-vous sur [http://localhost:3001](http://localhost:3001) et cliquez sur **Créer un projet**. Si Vite indique [un autre port](docs/technique/developpement.md#vite-utilise-un-autre-port), utilisez l’adresse affichée dans le terminal.

**Premier essai sans compte Trame** — Dans l’atelier, choisissez **Créer à partir d’un exemple** pour ouvrir un nouveau projet avec la première page de *La Cité d’Apex*. Sélectionnez une bulle, modifiez son texte dans **Propriétés** puis choisissez **+ → Aperçu** pour vérifier le résultat. Le brouillon reste dans ce navigateur.

Pour tester l’inscription par e-mail, [configurez Resend](docs/technique/configuration.md#envoi-des-e-mails-avec-resend). Pour enregistrer des projets sur un compte et publier des chapitres, [configurez Cloudflare R2](docs/technique/stockage.md).

## Documentation

- **Lire et créer** · [Catalogue et bibliothèque](docs/guides/lecture.md) · [Scénario et dialogues](docs/guides/scenario.md) · [Planches et webtoons](docs/guides/atelier.md) · [Publication et statistiques](docs/guides/publication.md)
- **Agent IA** · [Première conversation](docs/agent/conversation.md) · [Récit et références](docs/agent/recit.md) · [Illustrations et retouches](docs/agent/illustrations.md)
- **Configurer les services** · [Authentification et e-mails](docs/technique/configuration.md) · [Stockage R2](docs/technique/stockage.md) · [Fournisseurs IA](docs/technique/agent.md) · [Abonnements Polar](docs/technique/abonnements.md)
- **Développer et déployer** · [Commandes et dépannage](docs/technique/developpement.md) · [Catalogue et recherche](docs/technique/catalogue.md) · [Migrations Convex](docs/technique/migrations.md)
