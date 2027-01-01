# Trame

Atelier de création et de lecture de BD, mangas, comics et webtoons avec React, TanStack Start et Convex.

L’application inclut l’authentification Better Auth, la vérification d’email et la réinitialisation du mot de passe via Resend, les connexions Google et GitHub, ainsi que le stockage de fichiers avec Cloudflare R2. L’interface utilise Tailwind CSS et shadcn/ui. Le monorepo utilise Bun et Turborepo.

## Prérequis

- Bun : le projet déclare la version `1.3.0` dans `package.json`.
- Un compte Convex pour créer le backend de Trame.
- Un compte Resend et une adresse d’expédition configurée pour tester l’inscription par email.
- OpenSSL pour générer le secret d’authentification avec la commande ci-dessous.

## Installation et premier démarrage

Exécuter les commandes à la racine du dépôt, sauf indication contraire.

### 1. Installer les dépendances et initialiser Convex

```bash
bun install
bun run dev:setup
```

Suivre les instructions pour se connecter à Convex et créer un **nouveau projet pour Trame**. Le fichier `packages/backend/.env.local` contient ensuite la configuration du déploiement utilisé par la CLI Convex, notamment `CONVEX_DEPLOYMENT`.

### 2. Configurer les URL du frontend

Créer `apps/web/.env` :

```dotenv
VITE_CONVEX_URL=https://ton-deploiement.convex.cloud
VITE_CONVEX_SITE_URL=https://ton-deploiement.convex.site
```

Remplacer `ton-deploiement` par le nom du déploiement de développement créé à l’étape précédente. Les URL sont disponibles dans Convex :

- `VITE_CONVEX_URL` termine en `.cloud` et permet de communiquer avec le backend.
- `VITE_CONVEX_SITE_URL` termine en `.site` et permet d’appeler ses routes HTTP, notamment celles de l’authentification.

Si Convex génère une variable nommée `CONVEX_URL` dans le fichier du backend, utiliser sa valeur pour `VITE_CONVEX_URL` dans le frontend.

### 3. Configurer l’authentification sur Convex

**Les variables ajoutées dans un fichier `.env` local ne sont pas automatiquement transférées au déploiement Convex.** Les fonctions du backend lisent les variables configurées sur ce déploiement, via la CLI ou le dashboard Convex.

Depuis le dossier backend :

```bash
cd packages/backend
bunx --bun convex env set SITE_URL http://localhost:3001
bunx --bun convex env set BETTER_AUTH_URL http://localhost:3001
bunx --bun convex env set BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
cd ../..
```

`SITE_URL` définit l’origine autorisée de l’application. `BETTER_AUTH_URL` définit son URL de base pour l’authentification. Ces valeurs correspondent ici au serveur de développement local ; utiliser l’URL publique de l’application sur un déploiement de production.

Générer `BETTER_AUTH_SECRET` une seule fois lors de la configuration initiale et conserver cette valeur lors des démarrages suivants.

Les exemples utilisent `bunx --bun` pour exécuter la CLI avec Bun.

### 4. Configurer les emails sur Convex

La vérification d’email est activée dans Trame. **Resend doit être configuré pour terminer une inscription par email**, ainsi que pour réinitialiser un mot de passe.

Dans les paramètres du déploiement Convex de développement, ajouter :

| Variable         | Valeur à renseigner                                                             |
| ---------------- | ------------------------------------------------------------------------------- |
| `RESEND_API_KEY` | La clé API du compte Resend utilisé par Trame                                    |
| `EMAIL_FROM`     | L’expéditeur configuré dans Resend, par exemple `Trame <bonjour@ton-domaine.fr>` |

Ces variables peuvent aussi être définies avec `bunx --bun convex env set NOM_VARIABLE 'valeur'`, depuis `packages/backend`.

Les e-mails chargent les illustrations de `apps/web/public/email/` depuis `SITE_URL`. Si cette URL pointe vers `localhost`, les messageries externes ne peuvent pas afficher les illustrations. Le texte et le bouton restent visibles.

#### Alertes de nouveaux chapitres

Chaque lecteur peut activer les alertes avec la cloche d’une série suivie. Le suivi seul ne déclenche aucun e-mail. **Notifications → Séries suivies** regroupe les séries et leurs cloches. Le raccourci des paramètres et le lien « Gérer mes alertes » des e-mails ouvrent directement cet onglet. L’interrupteur général suspend ou reprend les envois sans perdre la sélection. Arrêter de suivre une série efface son alerte.

Les parutions immédiates et programmées utilisent la même file Resend que les messages d’authentification. Seules les adresses vérifiées reçoivent les alertes. Les corrections, les imports et le suivi d’un auteur seul ne déclenchent aucun envoi. Le lien dans l’e-mail ouvre une confirmation publique, sans connexion. Le désabonnement en un clic des messageries fonctionne par POST. Les images et le désabonnement utilisent les actions HTTP Convex. Vérifier que `VITE_CONVEX_SITE_URL` désigne le même déploiement que le backend.

Les deux seuils facultatifs suivants se règlent sur Convex. Ils s’appliquent aux **nouveaux envois d’alertes** et comptent tous les messages mis en file par Trame, y compris les e-mails d’authentification.

| Variable | Valeur par défaut | Période |
| --- | ---: | --- |
| `CHAPTER_EMAIL_DAILY_LIMIT` | 80 | Jour UTC en cours |
| `CHAPTER_EMAIL_MONTHLY_LIMIT` | 2 400 | Jour UTC en cours et 30 jours précédents |

Une valeur nulle ou invalide suspend les alertes. Les messages d’authentification restent prioritaires et ne sont jamais bloqués par ces seuils. En cas de dépassement, les alertes restantes sont réévaluées une seule fois à 00 h 01 UTC le lendemain et abandonnées après 24 h. Les notifications dans Trame restent disponibles.

Les compteurs sont propres au déploiement et démarrent à la mise en service. Ils ignorent les envois antérieurs, les autres applications et les e-mails entrants du compte Resend. Ajuster les seuils en gardant une marge pour ces usages et pour l’authentification, selon les [quotas du compte](https://resend.com/docs/knowledge-base/account-quotas-and-limits).

### 5. Lancer l’application

Depuis la racine du dépôt :

```bash
bun run dev
```

Cette commande lance le frontend et le backend Convex en mode développement. Ouvrir **[http://localhost:3001](http://localhost:3001)**.

Pour les démarrages suivants, `bun run dev` suffit si la configuration est déjà en place. Après une modification de `apps/web/.env`, redémarrer le serveur frontend.

## Où configurer les variables ?

| Emplacement                     | Usage                                                                                  |
| ------------------------------- | -------------------------------------------------------------------------------------- |
| `packages/backend/.env.local`   | Configuration locale de la CLI, notamment le déploiement ciblé par `CONVEX_DEPLOYMENT` |
| `apps/web/.env`                 | URL Convex du frontend et origine publique de Trame                                    |
| Variables du déploiement Convex | Configuration des fonctions backend : authentification, Resend, OAuth et R2            |

Ne pas copier tout le fichier du backend dans celui du frontend. Ajouter uniquement les variables nécessaires à chaque emplacement. Les variables préfixées par `VITE_` sont accessibles au navigateur : elles ne doivent pas contenir de secrets. Les fichiers `.env` locaux sont ignorés par Git.

## Référencement en production

Définir `VITE_SITE_URL` avant `bun run build` avec l’origine publique de Trame, par exemple `https://bd.example.org`. Utiliser le même domaine que pour `SITE_URL` sur Convex. Cette valeur fixe les URL canoniques, les aperçus de partage et le domaine du sitemap, même derrière un proxy. Si elle est absente, Trame reprend l’origine de la requête.

Déployer la requête Convex `comicPublications:sitemap` avec le frontend. Le serveur TanStack Start génère `/robots.txt` et `/sitemap.xml` à la demande. Les rediriger vers ce serveur si un CDN sert les fichiers statiques. Le sitemap inclut les pages publiques et les identifiants des chapitres publics, de leurs séries et de leurs créateurs. Les caches peuvent retarder une mise à jour de quelques minutes.

Le HTML initial contient les informations de partage, les données structurées et les premiers liens du catalogue. Les écrans de compte, les brouillons, les projets et les profils sans chapitre public restent en `noindex`. Après déploiement, vérifier les URL dans `/sitemap.xml` puis le soumettre à Google Search Console.

## Services complémentaires

Ces services sont nécessaires pour utiliser les fonctionnalités correspondantes.

### Connexion Google et GitHub

Créer les applications OAuth auprès des fournisseurs concernés, puis ajouter leurs identifiants dans les **variables du déploiement Convex** :

| Fournisseur | Variables                                  |
| ----------- | ------------------------------------------ |
| Google      | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| GitHub      | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |

Configurer également les URL de retour OAuth chez chaque fournisseur en fonction de l’URL de l’application.

### Fichiers et avatars avec Cloudflare R2

L’application stocke ses fichiers dans un bucket R2 privé. Le [Worker Cloudflare](packages/backend/storage/worker.ts) gère les transferts. La [configuration Wrangler](packages/backend/storage/wrangler.jsonc) cible le développement. Utiliser un bucket, un Worker et une clé distincts par environnement.

1. Créer le bucket privé dans la juridiction choisie et configurer les liaisons `FILES` (R2) et `IMAGES` (Cloudflare Images) dans Wrangler. Depuis `packages/backend/storage`, déployer le Worker avec `bunx wrangler deploy`.
2. Créer un secret aléatoire dédié d’au moins 32 caractères. Utiliser `bunx wrangler secret put FILES_SECRET` et saisir le secret à l’invite. Le Worker refuse les accès tant que la clé manque.
3. Depuis `packages/backend`, enregistrer le même secret avec `bunx --bun convex env set FILES_SECRET` et l’origine HTTPS du Worker avec `bunx --bun convex env set FILES_URL`. Ces deux variables restent côté serveur. Déployer Convex avant le frontend.
4. Vérifier la connexion avec `bunx --bun convex run files/check:connection`. La commande crée une petite archive de test, vérifie ses accès, son empreinte et la lecture du manifeste avec et sans taille annoncée, puis la supprime. Tous les résultats doivent être vrais.

Convex conserve les métadonnées dans `r2Files` et vérifie le propriétaire avant de signer un téléchargement privé de cinq minutes. Le navigateur envoie directement les fichiers à Cloudflare avec une URL de quinze minutes liée au contenu. Les réservations abandonnées expirent après une heure. Les liens publics restent valables six à sept jours. Le navigateur peut garder une image publique jusqu’à 24 heures, dans la limite de la validité du lien.

Le [cache des images publiques](packages/backend/storage/publicImages.ts) utilise l’[API Cache de Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/cache/). Le Worker vérifie la signature, la méthode et l’expiration à chaque requête. Seuls les `GET` complets des pages, couvertures, miniatures du catalogue et avatars publics peuvent partager une copie par objet R2 pendant une heure dans chaque centre de données. Le renouvellement quotidien du lien réutilise cette copie. Lors d’une suppression, le Worker retire la copie du centre qui traite la requête. Les copies des autres centres et celles des navigateurs peuvent subsister jusqu’à leur expiration.

Pour vérifier le cache, observer l’en-tête `X-Trame-Cache` dans l’onglet Réseau du navigateur, cache navigateur désactivé. Un premier `GET` sur une image absente du cache renvoie `MISS`. Une nouvelle lecture depuis le même centre renvoie `HIT` après la mise en cache. Les liens privés, les aperçus, les lectures partielles et les requêtes `HEAD` contournent le cache partagé (`BYPASS`). Le contrôle de signature précède ce cache, y compris pour les liens déjà utilisés.

Les aperçus, les téléchargements et l’insertion dans une planche partagent le [cache des images de l’agent](apps/web/src/lib/comic/agent/image-cache.ts). TanStack Query garde chaque fichier en mémoire dans l’onglet pendant dix minutes après sa dernière utilisation. Au-delà de 32 Mio de fichiers inactifs, les plus anciens sont retirés en premier. La déconnexion et le changement de compte ou de session vident ce cache et annulent les transferts en cours. Les images déjà intégrées aux brouillons restent dans les projets.

Le [schéma des fichiers](packages/backend/convex/files/model.ts) accepte uniquement les identifiants de `r2Files`. Avant de déployer ce schéma sur un environnement existant, vérifier les références des projets, des versions, des publications programmées, des chapitres, des séries, des avatars de recherche et des fichiers de l’agent. Toute référence à `_storage` doit avoir été migrée ou retirée, même si Convex Storage est vide. Le déploiement ne transfère aucun fichier automatiquement.

Si R2 est indisponible, les envois échouent. Les requêtes de données et les traitements côté serveur, notamment l’IA, peuvent encore consommer de l’egress Convex.

Les variables `R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID` et `R2_SECRET_ACCESS_KEY` du composant historique restent utiles aux installations qui ont déjà des avatars S3.

#### Classement du bucket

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

### Agent IA de l’atelier

L’agent accepte les comptes API personnels et, en option, [l’abonnement Trame via Polar](#abonnements-trame-avec-polar). Les créateurs peuvent choisir séparément le fournisseur de la conversation et celui des illustrations. Convex utilise TanStack AI pour les conversations avec Google Gemini, OpenAI et OpenRouter. La [connexion OAuth PKCE d’OpenRouter](https://openrouter.ai/docs/guides/overview/auth/oauth) revient sur `/api/openrouter`. Pour OpenRouter, configurer `SITE_URL` sur Convex avec l’origine exacte de l’application, en HTTPS en production.

#### De la demande à la planche

Pour créer une ou plusieurs pages, l’agent vérifie le découpage avant de dessiner. Pour chaque illustration, il peut reprendre jusqu’à trois dessins déjà terminés de la même demande pour retrouver un personnage ou un décor. Le [mode Directeur](#mode-directeur) ajoute une vérification visuelle des pages composées.

```mermaid
---
config:
  flowchart:
    rankSpacing: 26
    nodeSpacing: 44
    padding: 9
    wrappingWidth: 250
---
flowchart TD
    accTitle: Création de pages illustrées avec l’agent IA
    accDescr: L’agent vérifie le plan avant de le soumettre à l’auteur. Chaque dessin peut guider les suivants. En mode Directeur, l’agent relit les pages et compare les corrections à l’original. Seul l’auteur peut autoriser une retouche.

    demande(["Votre demande<br/>et vos annotations"]) --> plan["Préparer ou corriger<br/>le découpage des pages"]
    contexte["Fiches, images jointes<br/>et mémoire narrative"] --> plan
    plan --> controle["Vérifier les bulles, les effets<br/>et les onomatopées"]
    controle -->|Erreur ou oubli| plan
    controle -->|Plan prêt| accord["Vous validez le découpage<br/>et les images à générer"]

    accord --> references["Choisir les références du lieu<br/>et des personnages"]
    references --> dessin["Générer le dessin en gardant<br/>de la place pour le lettrage"]
    dessin -.->|Dessin suivant| references
    dessin -->|Dessins terminés| rendu["Assembler les pages et vérifier<br/>le placement des calques"]

    rendu -->|Standard| fin
    rendu -->|Directeur| analyse["Comparer les pages rendues<br/>aux références visuelles"]
    analyse -->|Autres éléments à vérifier| analyse
    analyse -->|Mise en page| calques["Ajuster le cadrage, les bulles,<br/>les sons et les effets"]
    analyse -->|Raccord à corriger| retouche["Vous acceptez ou refusez<br/>chaque retouche proposée"]
    analyse -->|Rien à corriger| fin
    calques --> comparer["Comparer la variante<br/>à l’original"]
    comparer -->|Autres éléments à comparer| comparer
    retouche -->|Dessins retouchés| comparer
    retouche -->|Sans modification| fin
    comparer --> fin(["Appliquer ou écarter<br/>la proposition"])

    classDef auteur fill:#fff1cf,stroke:#ac6200,color:#512e00,stroke-width:2px
    classDef verification fill:#e7f2ff,stroke:#37649b,color:#153765
    classDef action fill:#f2f4f7,stroke:#64748b,color:#1e293b
    classDef borne fill:#125f58,stroke:#125f58,color:#fff
    class accord,retouche auteur
    class controle,rendu,analyse,comparer verification
    class plan,contexte,references,dessin,calques action
    class demande,fin borne
```

L’agent choisit le nombre d’appels de chat nécessaires à la préparation. En mode Directeur, il fait de même pour examiner le rendu et comparer les versions. Chaque appel consomme du quota Trame ou peut être facturé par le fournisseur personnel. Vous pouvez suspendre la préparation ou l’analyse après l’appel en cours. Chaque retouche confirmée correspond à une nouvelle image facturable, même si vous conservez l’original.

#### Images de l’agent

Déployer le Worker de fichiers avec les liaisons `FILES` et `IMAGES` avant les fonctions Convex. Le Worker utilise [Cloudflare Images](https://developers.cloudflare.com/images/optimization/binding/) pour les zooms de page et les aperçus redimensionnés des annotations et du mode Directeur. Ces opérations consomment des transformations Images. Les références en taille d’origine passent directement par R2.

- Pour tous les fournisseurs, Convex vérifie le propriétaire et le brouillon, puis signe les accès privés aux références pour cinq minutes. Les fournisseurs chargent les images directement via ces liens. Le cache CDN public les exclut.
- Avec une connexion directe, Convex transmet au Worker privé de Trame les consignes, les liens et la clé personnelle du fournisseur dans le corps d’un POST signé en HTTPS. Le Worker utilise cette clé en mémoire pour un appel à [Gemini Interactions](https://aistudio.google.com/docs/image-generation) ou à [OpenAI Images](https://developers.openai.com/api/docs/guides/image-generation). Il ne suit aucune redirection et n’enregistre ni la clé ni le contenu des diagnostics du fournisseur. Ne pas journaliser les corps des requêtes.
- Le Worker réserve la destination R2 avant l’appel pour bloquer les envois en double. Il décode le résultat, contrôle son format et sa taille (12 Mo maximum) et remplace la réservation par l’image privée. Convex reçoit uniquement la taille, le format et l’empreinte SHA-256. En cas d’échec, Convex programme le nettoyage de la réservation après l’expiration de la commande.
- Pour chaque illustration approuvée, Convex soumet une seule [tâche OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation#asynchronous-image-jobs) et consulte son état. Le compte doit autoriser les URL temporaires. La rétention zéro (ZDR) est incompatible avec ces tâches. Aucune nouvelle commande ni transmission en Base64 ne suit un refus.
- OpenRouter conserve une copie temporaire de l’image et fournit une [URL signée valable 24 heures](https://openrouter.ai/docs/guides/features/zdr#signed-urls-for-generated-media). Traiter ce lien comme un secret. Convex le transmet dans le corps d’un POST signé au Worker, qui importe directement le fichier dans R2 après contrôle du format et de la taille (12 Mo maximum). Les clés OpenRouter restent dans Convex. Seuls l’identifiant R2 et les métadonnées sont conservés pour accéder à l’image.
- Si le suivi ou l’import échoue, vérifier la facturation avant de reprendre. Une génération terminée peut être payante même si le fichier n’a pas pu être enregistré.

#### Configuration des fournisseurs

Avant la première connexion, il est recommandé de définir un secret dédié dans le déploiement Convex. Depuis `packages/backend`, exécuter une seule fois

```bash
bunx --bun convex env set AGENT_ENCRYPTION_KEY "$(openssl rand -base64 32)"
```

Le serveur chiffre les clés avec AES-256-GCM et une clé dérivée par compte et fournisseur. À défaut de secret dédié, il utilise `BETTER_AUTH_SECRET`. Conserver le secret utilisé (32 caractères minimum) côté serveur. Un changement impose de reconnecter les fournisseurs.

1. Démarrer avec `bun run dev`, puis se connecter à Trame. Dans **Atelier → Agent IA**, associer OpenRouter ou choisir **Google Gemini** ou **OpenAI**. Une fois la conversation ouverte, les clés se gèrent dans **Modèles et réglages → Gérer les connexions IA** ou **Paramètres → Sécurité**. Les modèles de conversation et d’illustration se choisissent dans **Modèles et réglages**. [Clés Gemini dans Google AI Studio](https://aistudio.google.com/apikey) · [Clés OpenAI](https://platform.openai.com/api-keys)
2. Décrire la demande ou utiliser **Annoter avec l’IA**. L’agent adapte son travail à chaque consigne et peut combiner récit, dessin et lettrage dans une même proposition. Les exemples de la nouvelle conversation et du menu **Exemples de demande** suivent la sélection et les annotations en attente. Un clic ajoute au brouillon une demande complète qui nomme les calques concernés. Pour un dessin, le clic joint aussi son image, même si la mémoire narrative est désactivée. Vous pouvez modifier la demande ou retirer l’image avant l’envoi.
3. À l’envoi, le modèle reçoit les échanges récents, la liste des pages, un résumé des calques de la page active et les détails des calques modifiables annotés. Selon les réglages du fil, il reçoit aussi des extraits de la trame, la mémoire narrative, le texte intégral de **Histoire et univers** et jusqu’à huit fiches de personnages et de styles. Il peut recevoir quatre pièces jointes et jusqu’à quatre images en taille réduite liées aux suggestions et aux annotations. Les outils consultent cet instantané et peuvent agrandir les aperçus transmis. L’estimation de la place du texte et la détection des chevauchements hors rotation sont indicatives. Les illustrations utilisent les fiches de personnages et de styles actives, les pièces jointes et l’image source de chaque retouche.
4. L’agent choisit sa méthode à partir de la demande et du projet. Il peut répondre directement, consulter les outils de l’atelier ou préparer la proposition en plusieurs étapes. Le **Plan de travail** suit les opérations réellement engagées et les commandes vérifiées. Déplier le résumé pour consulter les pages, cases ou calques concernés, les résultats des contrôles, leur durée et les compteurs d’appels et de jetons. Une **correction validée** reste visible et sort du compteur **à revoir**. La préparation n’a pas de durée maximale. Chaque appel au modèle dispose de 220 secondes dans une tâche Convex distincte. Si une tâche reste sans réponse pendant cinq minutes, seule cette étape est interrompue. L’agent choisit le nombre de lectures et de simulations utiles à la demande. Avec un abonnement Trame, le serveur vérifie le quota avant chaque appel au modèle. Si un tour répète uniquement des consultations déjà effectuées, ou si trois tours consécutifs ne fournissent aucun résultat ni diagnostic nouveau, le serveur ferme les outils et demande à l’agent de conclure avec les résultats disponibles. Si une étape de composition ne fait que répéter des commandes déjà vérifiées ou demande une suite sans avancer, la préparation s’arrête.
5. Vérifier le découpage, le fournisseur et le nombre d’images avant de confirmer, y compris en mode **Automatique**. Chaque demande peut concerner quatre planches et seize illustrations au maximum. Avec Trame, l’estimation indique la part du quota mensuel commun utilisée par les images sélectionnées. Avec un compte personnel, le fournisseur facture le chat et les images séparément. Le détail affiche une estimation quand le tarif par image est connu.
6. Pour une suite de deux planches, l’agent peut par exemple préparer une page à la fois, puis placer le lettrage et les effets sur les cadres calculés. Convex vérifie et sauvegarde les commandes cumulées avant de lancer l’étape suivante. Seule la proposition complète est soumise à l’auteur. L’agent peut corriger une fois une étape invalide. **Arrêter après cet appel** laisse l’appel en cours se terminer et empêche le suivant. Après une pause ou une erreur, **Reprendre la préparation** poursuit la demande à partir de la dernière étape validée, même avec un autre modèle. Par exemple, si le lettrage échoue après deux pages validées, l’agent reprend le lettrage. Avant la première sauvegarde, **Réessayer** relance la préparation avec la demande et ses références d’origine. **Écarter la proposition** supprime le point de reprise. Les erreurs de réseau et de facturation ne déclenchent aucune relance automatique. Pour Gemini via OpenRouter, le format JSON du plan est décrit dans les instructions et vérifié par Convex. Google Vertex refuse la combinaison de `response_format` et des outils sur cette route.
7. Convex poursuit la génération après fermeture de l’onglet. **Reprendre** conserve les illustrations terminées. Dans le détail de la préparation ou d’une illustration, déplier **tentative précédente** pour retrouver son modèle, ses étapes, l’erreur et le coût communiqué. Le total sous le découpage inclut les essais facturés sur les comptes personnels, même en cas d’échec. Un prix non communiqué rend ce total partiel. Les anciens échanges conservent le niveau de détail disponible à l’époque. Après une interruption réseau, vérifier la facturation avant de relancer un appel sans réponse.
8. Les conversations privées suivent le brouillon lors du premier enregistrement. À la réouverture de l’atelier, **Agent IA** retrouve la dernière conversation sélectionnée pour cette BD et ce compte. Un lien de notification ouvre directement la conversation concernée. Après réouverture ou modification du projet, examiner la proposition sur le canevas. L’application crée une seule entrée dans l’historique. Enregistrer une première fois pour activer la synchronisation des calques et des images sur le compte (100 pages et 80 Mio maximum).

#### Écrire dans Trame depuis la conversation

Dans **Agent IA**, choisissez **Construire la trame** ou **Créer les personnages**, ou écrivez directement votre demande. Par exemple, « Relis l’intrigue de la série. Dans le chapitre, crée un indice et une révélation, relie-les par Prépare et mets à jour la fiche de Susanne. »

Avec **Références → Trame** activé, l’agent peut parcourir les fils, les cartes et leurs liens dans la série et le chapitre ouvert (`readStoryGraph`), puis lire des cartes ou le scénario en entier (`readStoryNodes`). La conversation utilise la version de travail au moment de l’envoi. Le modèle reçoit les extraits choisis et les résultats des consultations qu’il demande. Désactivez **Trame** pour retirer les deux cartes du récit et les extraits. **Histoire et univers**, les personnages et les styles ont leurs propres interrupteurs. Seules les fiches actives sont consultables avec `readReferences`.

Le journal indique les lectures, les outils utilisés et les choix narratifs partagés par l’agent. Cliquez sur une lecture pour retrouver la trame ou la carte, ou sur une fiche pour consulter la version envoyée. Trois outils préparent des changements soumis à votre accord.

- `proposeStoryChanges` crée ou modifie les fils, les cartes et les relations entre cartes. Il peut aussi retravailler le résumé de l’intrigue ou le scénario, prévoir un événement pour un chapitre et rattacher une carte à une page ou à une idée de série existante.
- `proposeReferences` prépare les textes des personnages, des styles et de **Histoire et univers**. Les images des fiches existantes sont conservées.
- `proposeSeries` prépare le rattachement à une série existante ou la création d’une série du même format. L’atelier détermine les brouillons à rattacher à partir des liens entre les chapitres. Le modèle reçoit leurs numéros et ne choisit aucun identifiant de projet.

**Retrouver une série.** Depuis un brouillon indépendant, choisissez **Retrouver ma série** dans les suggestions de la conversation. Avec le partage de Trame activé, l’outil `searchSeries` consulte les titres, résumés et courts extraits d’intrigue des séries de votre compte au même format (BD ou webtoon). Le journal indique les séries consultées. Si plusieurs résultats correspondent, précisez lequel utiliser. **Regrouper en série** permet aussi de proposer une création si aucune série ne convient. Une série du même titre, même avec des différences d’accents, de casse ou de ponctuation, est proposée en priorité.

**Vérifier le rattachement.** Relisez le titre et les brouillons concernés. Les numéros de travail déjà occupés sont réservés et la proposition indique les éventuels décalages. Les titres des fichiers restent intacts. En cas de fiches de personnage ou de style homonymes, corrigez leurs noms puis demandez une nouvelle proposition. Traitez les autres propositions de la réponse, puis confirmez le rattachement ou choisissez **Écarter**. Même en mode automatique, **Tout accepter** laisse cette décision séparée.

La série existante garde son intrigue. Une série créée avec **Créer et rattacher** reprend la trame de l’onglet **Série** du chapitre ouvert. Les fiches sont partagées entre les chapitres. Les planches locales restent sur l’appareil, les projets enregistrés sur le compte y restent, et rien n’est publié. Si la connexion ou l’écriture locale s’interrompt après validation, **Terminer le rattachement local** reprend l’opération depuis la conversation sans créer une deuxième série.

Pour travailler dans un autre chapitre, écrivez par exemple « Prépare la trame du chapitre 2 » ou « Ouvre le chapitre 3 ». L’agent indique le numéro visé dans `proposeStoryChanges` avec `targetChapter`. L’atelier recherche le chapitre ou le brouillon correspondant dans la même série. Lorsque plusieurs brouillons correspondent, choisissez celui à ouvrir. **Ouvrir**, **Ouvrir et appliquer** et **Créer et ouvrir** précisent l’action avant votre accord. Une simple demande d’ouverture ne crée aucun brouillon manquant.

Un nouveau chapitre est un brouillon privé sur cet appareil, au format du projet. Pour un projet indépendant sans numéro, l’atelier prend le projet ouvert comme premier chapitre et copie la trame de série dans le nouveau brouillon. Il conserve localement le lien entre ces chapitres. La conversation reste dans le projet de départ. Le modèle reçoit les numéros connus et la trame partagée du projet actif. Pour un autre chapitre, il peut proposer des ajouts au scénario et de nouvelles cartes reliées, sans remplacer le contenu déjà présent ni modifier les planches du projet de départ.

Si l’agent propose plusieurs cartes sans préciser de liens, Trame les relie par **Puis** dans l’ordre proposé, séparément pour chaque fil. Les liens apparaissent dans la proposition avant validation. Les relations explicites et les cartes demandées comme indépendantes sont conservées. Pour une ancienne proposition déjà acceptée dont les cartes sont encore isolées, **Relier les cartes** ajoute ces liens sans recréer les cartes.

L’agent peut corriger ses propositions de série, de chapitre et de fiches tant qu’il progresse. Chaque nouvelle proposition valide remplace le lot du même périmètre. Le journal précise les motifs de refus connus, par exemple un lien vers une carte inconnue. Une correction validée reste visible dans la même tentative.

Si le modèle termine avec une réponse JSON illisible ou incomplète, l’agent peut la corriger une fois, même après de simples lectures. **Correction par l’agent** indique la reprise dans le journal. Les résultats des outils sont réutilisés et les lots vérifiés sont préservés. Le quota et la pause restent contrôlés avant chaque appel supplémentaire. Les erreurs réseau, un refus du fournisseur ou une limite de longueur signalée ne déclenchent pas cette reprise. Si les propositions de Trame sont déjà vérifiées, une conclusion en texte simple peut les accompagner sans appel supplémentaire. Une réponse illisible ne fournit jamais de commande de planche.

Vérifiez **Version à l’envoi** et le résultat proposé. **Appliquer** et **Écarter** agissent séparément sur la série, le chapitre et les fiches, même en mode **Automatique**. Dès que plusieurs blocs restent à valider pour la dernière réponse, **Tout accepter** apparaît au-dessus de la zone de saisie. Dans une réponse plus ancienne, le bouton reste avec les propositions. Il respecte les choix déjà faits et les planches conservent leurs propres commandes.

Les modifications de trame rejoignent l’historique de l’éditeur correspondant. Les fiches sont enregistrées ensemble dans la bibliothèque du projet ou de la série. Si une trame ou une fiche concernée a changé, demandez une proposition mise à jour. Le journal conserve votre décision après réouverture.

#### Suivre la génération

La réponse et le **Choix créatif** apparaissent séparément, au fil des fragments reçus. Pendant la rédaction, le chat affiche aussi des **brouillons** repliables pour la série, le chapitre et les fiches. Certains fournisseurs envoient le texte d’un outil en un seul bloc. Pour les lots longs, l’aperçu privilégie les derniers éléments rédigés.

Les brouillons sont en lecture seule. À la fin, les propositions vérifiées les remplacent et vous pouvez relire chaque lot complet avant de choisir **Appliquer** ou **Écarter**. En cas d’interruption, les textes provisoires disparaissent.

Pendant la préparation, le journal affiche le temps écoulé, les pages fournies en contexte et les fiches jointes. L’agent peut expliquer un choix de cadrage, de rythme ou de lettrage au début de chaque étape créative. Déplier un outil pour lire son nom technique. Son résultat, la cible et la durée restent visibles dans le journal. **Détails techniques** regroupe le modèle, les appels, les jetons et le coût disponible.

La page active, la fin du récit et les aperçus joints décrivent le contexte de la demande. Les lignes de consultation apparaissent lorsqu’un outil est effectivement appelé. L’agent choisit les lectures utiles selon le sens de la demande. Il peut relire le chapitre (`readChapter`), examiner une page (`readPage`), agrandir un aperçu joint (`getPagePreview`), consulter une section du scénario partagé (`readStoryPlan`) ou retrouver les mentions d’un personnage (`readCharacters`). Plusieurs consultations peuvent être regroupées. Chaque tour d’outils entraîne un nouvel appel au modèle pour exploiter les résultats.

La mention **Suite après la page 6** indique le point de départ retenu après une lecture réussie. Elle reste visible quand le journal est replié. Cliquer sur la cible d’une consultation pour retrouver la planche ou la fiche quand elle est disponible. La reprise d’une étape sauvegardée conserve le point de départ et les références de la demande initiale.

Le **Brouillon de l’étape** compte les éléments repérés dans la réponse en cours, notamment les pages, les cases, les scènes, les bulles et les effets. Ces chiffres provisoires dépendent des fragments envoyés par le fournisseur. Les compteurs repartent à zéro à chaque appel. Seules les étapes vérifiées et sauvegardées permettent une reprise. Un **Brouillon non validé** reste consultable sous forme de compteurs dans la tentative interrompue.

Une fois le découpage approuvé, le chat indique la planche et la case de l’illustration en cours, avec son résumé lorsqu’il est disponible. Les miniatures situent les dessins terminés et celui en cours sur les planches dont le découpage est connu. Les choix créatifs des étapes validées se retrouvent en dépliant le résumé de l’activité.

#### Continuité et composition

Dans le découpage, ouvrir **Prompt et repères de continuité** pour vérifier les personnages visibles, le décor et les détails à reprendre des références lorsque l’agent les a indiqués. Modifier le prompt retire les repères de cette case pour éviter de réintroduire des consignes périmées.

Après validation, l’agent adapte les références à chaque dessin. Il utilise les fiches de style actives, les fiches des personnages présents, les images jointes ou sélectionnées pertinentes et les aperçus du récit disponibles. Il peut aussi transmettre au fournisseur d’illustrations jusqu’à trois dessins déjà terminés de la même demande pour retrouver un personnage ou un lieu, même après un changement de page. La sélection suit les cases retenues et les images réellement terminées lors d’une reprise. Une retouche garde son image source en première position.

Pour une création, l’agent peut relire le découpage et proposer les onomatopées ou effets manquants dans les cases illustrées. Ces éléments restent des calques modifiables. Les emplacements du lettrage et des impacts guident le dessin dès la génération.

Le contrôle local du rendu s’effectue dans l’atelier avant application, sans appel de modèle supplémentaire. Il compare le lettrage ajouté avec les masques de cases, les autres textes et les points d’impact. Sur un nouveau panorama, une diagonale peut se décaler pour éviter une zone très contrastée si l’agent a explicitement indiqué que cette découpe était libre. Les découpes sans indication conservent leurs coordonnées. Survoler **Rendu vérifié** pour voir les ajustements. Si un problème persiste, **Rendu à vérifier** invite à examiner la planche, y compris en mode automatique. Ce contrôle par échantillonnage ne reconnaît ni les visages ni le sens de la scène.

### Mode Directeur

Pour une seule demande, activer **Vérifier le rendu avec le Directeur** avant de valider les illustrations. Pour toute la conversation, ouvrir **Aperçu** ou **Auto** sous le message, puis choisir **Directeur** dans **Composition**. **Standard** reste le choix par défaut.

Le modèle de conversation reçoit les illustrations, jusqu’à quatre références visuelles, le rendu des pages concernées avec leurs calques visibles, les positions des éléments et les alertes locales. Il vérifie les raccords et peut ajuster le cadrage, les effets, les sons et le lettrage des nouveaux éléments. Si une variante est créée, il compare les deux rendus. Choisir un modèle capable de lire des images.

Le Directeur peut réaliser l’analyse et la comparaison en plusieurs étapes. Il décide quand conclure. Chaque étape supplémentaire exige une avancée vérifiable sur un nouvel élément du découpage. Les étapes validées sont enregistrées avant la suite. Chaque appel dispose de 220 secondes et d’une tâche distincte surveillée pendant cinq minutes. Le serveur vérifie le quota Trame avant chaque appel.

**Arrêter après cet appel** conserve le travail validé. Après une pause ou une interruption, choisir **Reprendre l’analyse** ou **Reprendre la comparaison**, éventuellement avec un autre modèle. L’atelier recrée les aperçus temporaires, qui expirent au bout d’une heure, et vérifie que les rendus correspondent toujours à la sauvegarde. La reprise conserve les réglages vérifiés et les illustrations déjà réalisées, y compris les retouches. Un appel interrompu peut avoir été facturé. Il ne sera pas relancé automatiquement.

Si une incohérence concerne le dessin lui-même, le Directeur indique la correction proposée pour chaque illustration. Cocher uniquement les dessins à reprendre et confirmer le nombre de retouches, ou choisir **Continuer sans retouche**. Chaque retouche confirmée lance une nouvelle génération, facturable même si vous conservez l’original. Les autres dessins signalés sont exclus des modèles visuels de la retouche. Le premier échec arrête la série sans relance automatique.

Utiliser **Comparer avant / après** pour consulter les observations, télécharger chaque PNG et choisir une version. **Appliquer** valide la version sélectionnée. En mode **Automatique**, l’atelier peut appliquer la version recommandée si le projet est inchangé et sans alerte. Un raccord signalé demande toujours une validation manuelle. Si la comparaison échoue après une retouche réussie, les deux rendus restent disponibles. La préparation des rendus reprend à la réouverture de la conversation si l’atelier était fermé.

Pour une création autonome déjà appliquée sur une seule page, **Recomposer avec Directeur** reprend la demande, ses annotations, le plan initial et les mêmes fichiers sur une nouvelle page. Cette reprise fonctionne sans générer d’image et présente toujours un aperçu.

### Dictée vocale

Dans **Atelier → Agent IA**, cliquer sur le micro à côté de la flèche d’envoi et autoriser l’accès au microphone. Le bouton ✓ termine la dictée. Le texte s’ajoute au brouillon et reste modifiable avant l’envoi. Le bouton × ou la touche Échap annule la dictée. Le micro nécessite HTTPS ou localhost.

- Dans **Modèles et réglages → Dictée vocale**, choisir **Automatique**, **Web Speech API** ou le modèle d’un fournisseur connecté. Le choix est propre à la conversation et indépendant du modèle d’illustration.
- Avec un modèle de conversation Trame, **Automatique** utilise la dictée du navigateur. Pour utiliser un compte personnel avec ce modèle, sélectionnez-le explicitement pour la dictée.
- Avec un modèle personnel, **Automatique** suit le fournisseur du chat. S’il est déconnecté, Trame choisit le premier compte disponible dans l’ordre OpenRouter, Google Gemini, OpenAI. Si un fournisseur choisi manuellement se déconnecte, Trame ne bascule pas sur un autre compte IA.
- Pour la dictée via un fournisseur IA, à la validation ou après deux minutes, l’action Convex `agent/dictation:transcribe` transmet l’extrait au fournisseur indiqué. OpenRouter utilise Whisper Large V3 Turbo, Google Gemini utilise Gemini Transcribe 1 et OpenAI utilise GPT-Transcribe. La limite est de 3 Mio par extrait. La transcription peut être facturée même si le message n’est jamais envoyé. Une fois la requête partie, annuler ignore le résultat.
- **Web Speech API** permet de préparer une demande en français sur les navigateurs compatibles, même avec un compte IA connecté. Trame l’utilise aussi quand aucun fournisseur n’est connecté. Le navigateur peut utiliser un service distant. Il faut connecter un fournisseur pour envoyer le texte à l’agent.
- Trame ne joint pas l’audio à la conversation et ne l’enregistre ni dans le stockage de fichiers Convex ni dans R2. La transcription a son propre quota par compte. Une erreur ne déclenche aucun nouvel appel automatique.

### Examiner les changements

L’agent peut modifier les calques déverrouillés de la planche active. Indiquer une case, citer un dialogue ou annoter une bulle suffit si la cible est identifiable. La sélection seule adapte les exemples de demande. Elle ne désigne aucune cible pour l’agent et ne joint aucune image. Un groupe verrouillé protège tous ses descendants.

L’agent peut découper une case, dessiner son contour, y placer des calques sous un masque d’écrêtage et changer leur ordre. Les effets, trames et onomatopées restent modifiables dans l’atelier. On peut préciser la direction des traits, la densité des points, la courbure des lettres ou la couleur du contour, sans relancer la génération de l’illustration.

Pour une onomatopée, donnez à l’agent le texte exact ou laissez-le imaginer le bruitage de la scène, dans la limite de 120 caractères. Il peut personnaliser les 48 styles de l’atelier ou définir directement le lettrage. Vous pouvez aussi lui demander de réécrire un son en conservant son apparence.

> Dans la deuxième case, fais entendre le freinage du train sur les rails mouillés. Invente un son qui s’étire puis s’interrompt brusquement. Incline les lettres dans le sens du mouvement et laisse le visage dégagé.

Le menu **Police** propose 50 polices réparties en 10 groupes. Recherchez un nom ou une catégorie, même sans les accents. Les aperçus se chargent à mesure qu’ils apparaissent dans le menu. Survolez un nom ou utilisez les flèches du clavier pour essayer une police sur la planche. Appuyez sur Échap pour conserver la police d’origine.

Cliquez sur l’étoile à côté d’une police pour l’ajouter aux **Favoris** ou l’en retirer. **Récentes** affiche les huit dernières polices distinctes que vous avez choisies, de la plus récente à la plus ancienne. Les simples aperçus ne comptent pas. Ces deux listes sont conservées dans le navigateur, séparément pour chaque compte et pour le mode invité.

L’agent dispose du même catalogue. Il peut choisir selon le style de la BD, l’ambiance de la scène, la voix du personnage et l’émotion de la réplique. Il peut s’appuyer sur les fiches de personnages et de styles ainsi que sur les polices déjà utilisées dans la planche active. Vous pouvez aussi lui indiquer une police par son nom.

> Dans ce webtoon de science-fiction, donne une voix mécanique à l’ordinateur de bord et une écriture plus intime aux pensées de Léa. Garde sa police de dialogue habituelle, même quand elle panique.

L’agent peut retoucher les points et les angles du tracé manga, régler l’irrégularité, passer au crayon ou déplacer la queue le long du contour. Les deux répliques d’une double bulle partagent la même police. L’agent peut déplacer et redimensionner chaque moitié, inverser le sens de lecture et régler les tailles de texte séparément. Le mode **Aperçu** montre ces changements sur la planche avant validation.

> Dans la double bulle, agrandis celle du bas et passe sa réplique à 28 px. Garde la bulle du haut telle quelle. Déplace la queue vers la droite en conservant sa forme.

Ouvrir le découpage depuis le chat ou, en mode **Aperçu**, cliquer sur **Examiner** au-dessus du canevas. La fenêtre affiche une case à la fois. Sur une planche à plusieurs cases, choisir une case dans la miniature ou dans la barre de navigation sur mobile. Pour les nouvelles illustrations, l’agent fournit un résumé en français avec le prompt. **Prompt complet** permet de consulter les consignes de génération. Si le résumé manque ou si le prompt a été modifié, le découpage affiche directement le prompt ou un extrait.

Tout est inclus par défaut. **Modifier** permet de décocher des éléments et, avant la génération, de corriger les prompts et les textes. Les cadres et le regroupement des calques se règlent dans **Options de la planche**. L’estimation suit les illustrations sélectionnées. **Enregistrer** conserve les choix pour la proposition en cours. **Annuler** restaure les choix précédents. Retirer une case conserve la position des autres cases. Rétablir un élément réactive les créations dont il dépend.

### Annoter avec l’IA

Dans l’en-tête de l’atelier, cliquer sur **Annoter avec l’IA**, à côté d’**Aperçu**. Cliquer ensuite sur la planche, un calque, une page ou une commande de l’interface. Sur le canevas, la note indique la position en pixels sur la planche et le calque visé. Si la demande concerne plusieurs pages existantes, la barre indique laquelle l’agent peut modifier. Les autres servent de référence.

Dans la fenêtre de découpage, le même bouton permet de cibler une illustration, un dialogue ou un texte. Le contour orange indique la zone ciblée. Le titre et les marges permettent de choisir la case entière.

Annoter un dessin, une case ou un groupe joint les images visibles correspondantes. Dans le découpage, seules les illustrations déjà générées peuvent être jointes. Une note sur un texte, une bulle, une commande de l’interface ou la planche entière n’ajoute aucune image. La mémoire narrative et les pièces jointes manuelles restent indépendantes.

La barre flottante et le chat affichent les miniatures des images jointes. Cliquer sur une miniature pour l’agrandir ou sur sa croix pour retirer uniquement l’image et conserver les consignes. Un même dessin visé par plusieurs annotations ou suggestions apparaît une seule fois. Au-delà de quatre images, seules les quatre premières sont jointes et toutes les notes sont transmises.

Après l’envoi, les miniatures restent consultables sous le message dans l’historique de la conversation. Cliquer sur une miniature pour revoir la version envoyée, même après une retouche du dessin dans l’atelier.

Pour viser la planche entière, cliquer sur l’icône de feuille dans la barre flottante en bas de l’écran. Dans la bulle, écrire ou dicter la modification puis valider avec la coche ou la touche Entrée. Cliquer sur un repère numéroté pour modifier la demande.

Dans la barre flottante, cliquer sur le compteur pour relire, corriger ou retirer les annotations. L’œil masque les repères et la corbeille efface les annotations de l’atelier ou du découpage ouvert après confirmation. La croix de la barre ou la touche Échap quitte le mode annotation et garde le brouillon.

**Envoyer** transmet toutes les annotations de la conversation en une seule demande. Les textes et les pièces jointes en attente dans le champ du chat restent dans le brouillon. Pour les joindre à la demande, ouvrir le compteur et choisir **Voir dans le chat**, puis envoyer le message depuis le chat.

**Générer** lance les illustrations retenues et joint les sources de retouche manquantes. Si seuls les dialogues restent, choisir **Continuer sans image**. Retirer une image déjà générée évite de l’insérer dans le projet, sans annuler son coût. Le mode **Automatique** applique les changements au projet inchangé dès qu’ils sont prêts.

### Références et mémoire narrative

Dans **Agent IA**, le bouton **Références** au-dessus du message résume ce qui accompagnera la demande en cours. Il indique l’accès à la trame, le nombre de pages de mémoire et les fiches retenues. **Cet envoi uniquement** regroupe le récapitulatif, les annotations et les pièces jointes du message. Le compteur exclut le contexte toujours inclus, affiché sous la sélection.

L’aperçu est replié par défaut. Le chevron à droite de **Gérer** ou **Ajouter** permet de le déplier ou de le replier. Le navigateur mémorise le dernier choix, même après un rechargement. Le compteur reste visible et les détails sont accessibles au survol dans les deux cas. Replier l’aperçu laisse la sélection intacte.

Cliquer sur **Gérer** ou **Ajouter** pour ouvrir **Trame → Références IA**. Le même compteur figure dans **Références jointes**. Les échanges récents, la liste des pages et les informations sur les calques de la page active figurent à part dans **Toujours inclus**.

Dans **Autres références**, activer une source disponible pour la faire passer dans la sélection. Une option activée sans contenu reste dans **Indisponibles pour ce message**. Les raccourcis **À créer dans Série** ouvrent la rubrique où préparer les repères manquants. Cliquer sur le nom de la conversation ou sur **Retour à la conversation** pour reprendre le brouillon avec ses pièces jointes.

L’option **Trame** donne accès aux cartes et joint les passages du scénario et des dialogues utiles à la demande. **Voir les extraits joints** permet de les lire avant l’envoi. La **Mémoire narrative** couvre le chapitre ouvert, y compris les planches qui suivent la page active. Une option activée peut ne rien joindre, par exemple si les planches sont vides. Les **fiches** actives accompagnent chaque demande du fil. Le **Récapitulatif de la série**, quand il est disponible, se choisit pour un seul message.

Dans **Trame → Série**, le volet de gauche regroupe **Univers**, **Personnages** et **Styles**. Les repères privés sont communs à tous les chapitres de la série. Ils restent propres au projet avant son rattachement à une série. Un nouveau chapitre y accède dès son ouverture, avant sa première sauvegarde.

Dans **Univers**, écrire les repères durables dans **Histoire et univers** (6 000 caractères), puis choisir **Enregistrer le texte**. Les modifications en cours restent disponibles pendant la navigation dans l’atelier et ne sont pas jointes avant leur enregistrement. Quand **Histoire et univers** est activé dans **Références IA**, l’agent reçoit le texte enregistré en entier à chaque message de cette conversation, même si le partage de la trame est désactivé. **Voir le texte joint** permet de le relire et **Modifier dans Série** ramène au champ d’écriture.

**Mes créations → Mes séries → Modifier la série** donne accès au même texte privé. Les textes distincts des anciennes fiches sont regroupés sans troncature. Un texte fusionné qui dépasse déjà 6 000 caractères peut être relu et raccourci. L’agent s’en sert pour préparer le récit et préserve les révélations à venir. Le texte n’est pas ajouté automatiquement aux consignes d’illustration. Si la série hérite de plus de huit fiches de personnages et de styles, sélectionner au maximum huit de ces fiches par conversation avant l’envoi.

Dans **Série → Personnages** ou **Série → Styles**, choisir **Ajouter un personnage** ou **Ajouter un style**. Donner un nom à la fiche, puis ajouter une description ou une image si nécessaire. Pour reprendre un dessin de la planche, le sélectionner dans l’atelier et choisir **Utiliser la sélection**. Cliquer sur une fiche pour la modifier. La corbeille permet de la supprimer après confirmation. Les deux catégories partagent une limite de huit fiches.

Dans **Références IA**, ouvrir une fiche pour lire sa description et agrandir son image. La consultation laisse la sélection intacte. Utiliser l’interrupteur de la fiche pour la joindre à la conversation ou la retirer. Les raccourcis **Personnages** et **Styles** mènent à la rubrique correspondante dans **Série**. Depuis cette rubrique, **Voir les références IA** ramène aux choix du fil.

Dans une nouvelle conversation, **Histoire et univers** et les fiches sont activés par défaut. Leurs interrupteurs sont indépendants du partage de la trame et de la mémoire narrative. Les choix du brouillon sont enregistrés avec le premier message. Ensuite, chaque changement est enregistré immédiatement pour ce fil. Une demande déjà envoyée garde ses références d’origine pour le chat et les illustrations.

La création, la modification et la suppression d’une fiche s’appliquent à tous les chapitres de la série. Chaque nouvelle fiche est active par défaut dans tous les fils. La mémoire narrative conserve uniquement le récit du chapitre ouvert. Son interrupteur et ceux des fiches restent propres à la conversation.

Pour créer une suite, décrire la scène dans **Agent IA** depuis n’importe quelle page du chapitre. Avec la mémoire activée, l’agent est invité à poursuivre la dernière scène du récit. On peut aussi choisir un autre départ, par exemple « Imagine une variante après la page 3 ». Les nouvelles pages sont ajoutées à la fin du projet. Parmi les planches existantes, seule la page de travail peut être modifiée.

Dans **Références IA**, choisir **Consulter le récit** pour relire les pages dans l’ordre du chapitre. La mention **Aperçu joint** repère les planches dont la mémoire transmet aussi l’image. **Ouvrir dans Pages et dialogues** mène directement au résumé de la page concernée.

Dans **Pages et dialogues → Résumés des pages**, choisir **Modifier** pour rédiger un résumé à partir d’un extrait ou corriger un résumé existant, même avant le premier envoi. **Enregistrer le résumé** conserve le texte (400 caractères maximum) sans modifier la planche ni envoyer de message.

Pour activer ou désactiver la mémoire, utiliser l’interrupteur à droite de **Mémoire narrative** ou **Inclure dans cette conversation** dans la fenêtre. Ces deux commandes sont synchronisées. Le choix est enregistré dès le changement pour chaque conversation et conservé à la réouverture de l’atelier. La mémoire est activée par défaut.

- Les conversations d’un même compte partagent les résumés de ce brouillon dans Convex. À chaque demande, l’atelier tient compte des pages du canevas, même avant enregistrement. Les planches vides et les calques masqués sont exclus de la mémoire. Une proposition entre dans le récit une fois appliquée au projet. Les anciennes demandes conservent leur périmètre d’origine.
- Le chat reçoit les résumés disponibles, des extraits de texte et jusqu’à quatre aperçus automatiques en plus des pièces jointes manuelles. L’atelier privilégie la dernière planche illustrée, les numéros de page cités et la planche active. Il recherche aussi les noms et lieux évoqués dans les résumés et garde si possible une place pour une planche à résumer. Pour chaque nouveau dessin, l’agent peut sélectionner jusqu’à deux de ces aperçus. Les retouches conservent leurs références habituelles.
- Le modèle résume jusqu’à quatre pages par réponse. Sur un long projet, la mémoire s’enrichit au fil des demandes. Le contenu supplémentaire peut augmenter la consommation de jetons. Aucun appel de fond payant n’est lancé.
- Quand une planche change, son extrait et son aperçu sont actualisés. Le modèle peut renouveler un résumé automatique. Les résumés rédigés ou corrigés manuellement restent associés à la planche, même si elle est temporairement vide.

Les tests de l’agent se lancent avec `bun test` à la racine. Ils simulent les appels aux services externes.

### Abonnements Trame avec Polar

L’intégration est facultative. Le [composant Convex Polar](https://www.convex.dev/components/polar) gère les clients, les produits, le paiement hébergé, le portail et la synchronisation des abonnements. Seules les fonctions de l’atelier utilisent la clé OpenRouter de Trame. Les comptes personnels restent disponibles sans abonnement.

1. Utiliser une organisation Polar de test et un déploiement Convex de développement. Créer **Trame Pro** et **Trame Studio**, chacun avec un seul prix fixe mensuel actif, sans essai. Activer les changements d’offre et la résiliation dans le portail client. Limiter les abonnements simultanés dans Polar.
2. Créer un jeton d’organisation avec les permissions du [guide du composant](https://www.convex.dev/components/polar). Ajouter un webhook au format Polar, version `2026-10`, vers `https://<déploiement>.convex.site/polar/events`. Sélectionner `product.created`, `product.updated`, `subscription.created` et `subscription.updated`. Pour les recharges, ajouter `order.paid` et `order.refunded` au même [webhook](https://polar.sh/docs/integrate/webhooks/events).
3. Renseigner les variables suivantes sur **le déploiement Convex**. Utiliser le tableau de bord ou `bunx --bun convex env set NOM` depuis `packages/backend`. Conserver les secrets côté serveur, sans préfixe `VITE_`.

| Variable | Valeur |
| --- | --- |
| `SITE_URL` | Origine de Trame pour les retours du paiement et du portail |
| `POLAR_SERVER` | `sandbox` par défaut, `production` sur le déploiement de production |
| `POLAR_ORGANIZATION_TOKEN` | Jeton de l’organisation Polar |
| `POLAR_WEBHOOK_SECRET` | Secret de signature du webhook |
| `POLAR_PRO_PRODUCT_ID`, `POLAR_STUDIO_PRODUCT_ID` | Deux identifiants de produits distincts de cette organisation |
| `TRAME_OPENROUTER_KEY` | Clé dédiée à Trame avec un plafond de dépenses chez OpenRouter |
| `TRAME_MONTHLY_USD` | Budget mensuel partagé entre assistant et images par abonné Pro, en dollars, nombre positif avec point décimal |
| `TRAME_MONTHLY_STUDIO_USD` | Budget mensuel complet par abonné Studio, en dollars. En son absence, Convex utilise quatre fois le budget mensuel Pro. |

4. Lancer `bun run dev` à la racine. Pour importer les produits créés avant l’activation du webhook, exécuter `bunx --bun convex run billing/polar:syncProducts` depuis `packages/backend`.
5. Avec une adresse vérifiée, ouvrir **Paramètres → Abonnement**. Vérifier les prix, payer en mode test, puis contrôler l’activation après réception du webhook signé. Tester un changement d’offre et une résiliation depuis le portail. **Les générations OpenRouter restent payantes en mode test Polar.**

Le quota mensuel Trame est commun à l’assistant et aux images, tous projets confondus. Polar fixe le début et la fin de chaque période de facturation (`currentPeriodStart` et `currentPeriodEnd`). Le quota revient à 100 % sans cumul quand Polar confirme une nouvelle période active. Si la confirmation tarde, les appels Trame sont suspendus dès l’échéance. Le retour du paiement ne donne aucun droit à lui seul.

Un changement d’offre sur le même abonnement en cours de période conserve les dépenses et les réservations. Une résiliation en fin de période laisse l’accès ouvert jusqu’à l’échéance. Le coût d’un appel terminé après le renouvellement reste rattaché à sa période d’origine.

Avec `TRAME_MONTHLY_USD=5` et `TRAME_MONTHLY_STUDIO_USD=18`, l’interface affiche un quota Studio de 3,6 fois celui de Pro. Ce rapport suit les budgets configurés. Les montants en dollars restent côté serveur.

**Passage au quota mensuel.** Renseigner les deux variables mensuelles sur Convex avant de déployer pour fixer les nouveaux budgets. En leur absence, Convex accorde en une seule fois quatre fois les anciens budgets hebdomadaires (`TRAME_WEEKLY_USD` et `TRAME_WEEKLY_STUDIO_USD`, ou les anciens budgets séparés `TRAME_WEEKLY_CHAT_USD` et `TRAME_WEEKLY_IMAGES_USD` pour Pro). Dès que `TRAME_MONTHLY_USD` est définie, les variables hebdomadaires sont ignorées pour les deux offres.

L’ancien compteur ne conservait que la dernière semaine utilisée. Si elle a commencé dans la période de facturation en cours, ses dépenses et réservations sont reprises automatiquement. Les semaines déjà écrasées ne peuvent pas être reconstituées. Aucune migration manuelle des compteurs n’est nécessaire.

Dans l’atelier, les indicateurs en bas du panneau **Pages et calques** suivent les modèles choisis indépendamment pour l’assistant et les illustrations dans la conversation active.

- Avec **Trame**, l’anneau indique le quota mensuel restant. Un second anneau indique le solde des recharges éventuelles. Le survol du compte révèle les pourcentages et la date de réinitialisation. Le panneau signale les seuils de 25 %, 10 % et 5 % restants.
- Avec **OpenRouter**, le [solde du compte personnel](https://openrouter.ai/docs/api/api-reference/credits/get-remaining-credits) s’affiche en dollars si la clé autorise sa lecture. Il s’actualise après chaque réponse de l’agent et chaque image générée via ce compte, y compris au cours d’une série.
- Si l’un des modèles passe par Trame et l’autre par OpenRouter, l’anneau entoure l’avatar et le solde apparaît à droite. Le survol précise quel fournisseur sert à chaque usage.
- Avec uniquement des clés personnelles **Gemini** ou **OpenAI**, le logo du fournisseur remplace le chevron. Si les deux fournisseurs sont utilisés, leurs logos apparaissent côte à côte, celui de l’assistant en premier. Les [logos de Lobe Icons](https://github.com/lobehub/lobe-icons/tree/master/packages/static-svg) sont hébergés avec l’application.

Le menu du compte donne accès aux deux indicateurs dès que les comptes correspondants sont connectés. **Détail de la consommation** indique la part du quota Trame utilisée par l’assistant et les images. Le menu permet aussi d’actualiser le solde OpenRouter manuellement, de consulter les éventuels crédits offerts sous conditions et d’accéder à la facturation de Google Gemini et d’OpenAI. Le plafond de la clé OpenRouter peut limiter les dépenses.

| Accès | Scénario et dialogues | Illustration et retouche |
| --- | --- | --- |
| Pro et Studio | Gemini 3.8 Flash, Claude Haiku 5.5 | Seedream 5.0 Flash, Nano Banana 2.1 |
| En plus dans Studio | Claude Sonnet 5.5, Gemini 4 Hydrogen | Nano Banana 3, GPT Image 2.6 Sunburst |

Le [catalogue](packages/backend/agent/catalog.ts) distingue les identifiants de l’abonnement des modèles payés par le compte OpenRouter personnel. Ce dernier donne accès à tous les modèles intégrés, même sans abonnement. Les conversations Trame conservent leurs identifiants enregistrés. Les choix par défaut correspondent désormais à Gemini 3.8 Flash et Seedream 5.0 Flash, et le choix économique de conversation à Claude Haiku 5.5.

Pour tester un changement d’offre, passer de Pro à Studio dans le portail Polar et attendre la synchronisation. Vérifier que les modèles Studio se déverrouillent dans les réglages, la validation et la reprise. Après un retour à Pro, l’utilisateur peut remplacer les sélections verrouillées et conserve ses autres choix. Convex vérifie les droits avant chaque appel facturé à Trame.

Convex réserve une estimation avant chaque appel, y compris les échanges intermédiaires de l’agent. Le coût renvoyé par OpenRouter ajuste cette réservation. Si le coût reste inconnu, l’estimation est conservée. Le dernier appel peut coûter davantage que prévu, sans supplément pour l’abonné. Calibrer le budget et les [estimations par modèle](packages/backend/convex/billing/quota.ts) avant ouverture. Aucun basculement automatique sur un compte personnel n’a lieu.

Avant la mise en production, faire valider l’activité par Polar selon sa [politique d’utilisation](https://polar.sh/legal/acceptable-use-policy), vérifier les [conditions OpenRouter](https://openrouter.ai/terms) et celles des modèles, puis utiliser les identifiants, produits et webhook propres à la production.

#### Recharges ponctuelles pour Pro et Studio

1. Dans l’organisation Polar de test, ouvrir **Catalog → New Product** et créer trois [produits](https://polar.sh/docs/features/products) en **One-time purchase** avec chacun un seul prix fixe actif et positif (**Fixed price**). Définir les prix de vente dans Polar. Éviter les remises de 100 %, les commandes à montant nul sont ignorées.
2. Vérifier les événements du webhook ci-dessus, déployer le backend et le frontend, puis renseigner les identifiants **des produits** sur le déploiement Convex correspondant. Chaque produit doit être distinct des autres recharges et des deux abonnements. Une recharge sans identifiant ou sans tarif valide reste masquée. Si nécessaire, synchroniser le catalogue depuis `packages/backend` avec `bunx --bun convex run billing/polar:syncProducts`.

| Produit suggéré | Variable Convex | Budget interne | Part de Pro (5 $) | Part de Studio (18 $) |
| --- | --- | ---: | ---: | ---: |
| Trame · Recharge S | `POLAR_TOPUP_SMALL_PRODUCT_ID` | 2,50 $ | 50 % | 13,9 % |
| Trame · Recharge M | `POLAR_TOPUP_MEDIUM_PRODUCT_ID` | 5 $ | 100 % | 27,8 % |
| Trame · Recharge L | `POLAR_TOPUP_LARGE_PRODUCT_ID` | 10 $ | 200 % | 55,6 % |

Les [capacités internes](packages/backend/convex/billing/config.ts) sont identiques pour les deux offres. Le montant payé est celui de Polar. Lancer l’achat depuis **Paramètres → Abonnement → Recharges ponctuelles** avec un compte abonné et vérifié. Seules les commandes associées à une session de paiement créée par Trame sont créditées. Éviter les liens de paiement publics et les ventes directes hors de l’application.

Pour tester, effectuer un achat en sandbox, vérifier l’historique et l’anneau extérieur turquoise dans l’atelier, puis rejouer `order.paid` et vérifier que le solde reste identique. Un [remboursement](https://polar.sh/docs/features/refunds) partiel réduit la capacité initiale au prorata du montant hors taxes remboursé. Un remboursement intégral retire le solde de la recharge. Vérifier `order.refunded` avant d’activer les produits de production.

Chaque achat reste valable 90 jours, y compris après un renouvellement ou un changement d’offre. Un abonnement actif est nécessaire pour l’utiliser. L’expiration continue pendant une interruption. Le solde qui expire le plus tôt est consommé en premier, avec priorité au quota mensuel à date égale. L’anneau intérieur affiche le quota mensuel, l’anneau extérieur la part restante des recharges encore valides. Une recharge ne change ni les modèles inclus ni la date de renouvellement.

## Limitation des requêtes

Les seuils du composant [Rate Limiter de Convex](https://www.convex.dev/components/rate-limiter) se règlent dans [`rateLimits.ts`](packages/backend/convex/rateLimits.ts). Chaque opération dispose d’une réserve qui se recharge en continu. Par exemple, `perMinute(6, 3)` autorise trois commentaires de suite, puis rend un envoi possible toutes les dix secondes.

- Les quotas s’appliquent par compte, tous projets confondus. Les mentions « J’aime », les abonnements et les modifications de la bibliothèque partagent un quota. L’envoi, la validation et la reprise d’une demande IA en partagent un autre. Les illustrations d’une génération en cours ne consomment pas de demande supplémentaire.
- La connexion par email, l’inscription, la vérification et la réinitialisation ont chacune un quota par adresse. Le compteur utilise une signature de l’adresse normalisée avec `BETTER_AUTH_SECRET`, même si aucun compte ne correspond.
- Les fichiers ont des quotas séparés par opération. Les envois sont décomptés avant lecture du contenu, y compris si le fichier se révèle illisible. La génération d’URL d’envoi R2 et la synchronisation des métadonnées exigent une session.
- Le compteur de vues a un plafond par chapitre, après déduplication sur 24 heures. Les vues excédentaires sont ignorées et la lecture reste accessible.

En cas de dépassement, les mutations renvoient une erreur `RateLimited` avec `retryAfter` en millisecondes. Les routes HTTP concernées renvoient le statut `429` et l’en-tête `Retry-After` en secondes. Les tests s’exécutent avec `bun test packages/backend` sans déploiement distant.

## Retrouver ses lectures

Après connexion, ouvrir **Ma bibliothèque** depuis le menu du compte. La page `/bibliotheque` s’ouvre sur **En cours** et permet de reprendre la lecture à la page enregistrée. Les commandes en haut de page permettent de filtrer les BD et les webtoons, de basculer entre liste et grille et de créer une collection.

- **Terminées** rassemble les séries dont le lecteur a fini le dernier chapitre public. Une nouvelle parution les remet dans **En cours**.
- **Nouveautés** regroupe les chapitres publiés depuis la première lecture ou le début du suivi, jusqu’à leur ouverture. Marquer une notification comme lue laisse le chapitre dans cette liste.
- **Historique** indique la dernière lecture de chaque chapitre. Pour les lectures antérieures à cette fonctionnalité, seul le dernier marque-page de chaque série est disponible.
- Sur la fiche d’une série ou à la fin d’un chapitre, **Bibliothèque** permet de cocher **À lire plus tard**, **Favoris** et plusieurs **Collections** privées. Ouvrir un nouveau chapitre de la série la retire de la liste d’attente. Supprimer une collection préserve les séries et les autres classements.
- **J’aime** ajoute un cœur au compteur de la série. **Suivre** ajoute la série aux **Séries suivies** et active les notifications de parution. La cloche permet de recevoir aussi un e-mail. Les favoris restent privés et indépendants de ces deux actions.

Déployer le schéma, les index et les fonctions Convex avant le frontend. Les anciens suivis conservent leur cœur, leur date et leurs alertes. Le lecteur peut ensuite retirer son cœur ou arrêter le suivi séparément, sans migration manuelle.

## Enregistrer, publier et restaurer un chapitre

1. L’atelier enregistre le brouillon sur l’appareil. Choisir **Enregistrer sur mon compte** pour activer la synchronisation automatique du projet ouvert après huit secondes sans modification. Le statut sous le titre indique ce qui est enregistré et ce qui est en ligne. **Publier** enregistre aussi les modifications avant d’ouvrir la confirmation.
2. Chaque publication crée une version numérotée. Pour corriger un chapitre, rouvrir le projet et choisir **Publier les modifications** dans l’atelier. Si la correction se trouve déjà dans un autre brouillon, ouvrir celui-ci dans l’atelier, choisir **Publier**, sélectionner la série puis **Corriger un chapitre existant**. Vérifier le chapitre cible avant de remplacer son brouillon. Le numéro du chapitre, son lien, les commentaires et les statistiques restent les mêmes. Cocher la case pour prévenir les abonnés de la correction.
3. Ouvrir le menu **⋯** du chapitre ou du projet dans la barre latérale pour accéder à **Exporter** et à **Historique des versions**. Dans l’historique, comparer au brouillon ou restaurer une version. La restauration et le remplacement conservent le brouillon précédent. La publication en ligne et les sorties programmées restent inchangées.
4. Depuis **Mes créations**, ouvrir le menu **⋯** du projet et choisir **Publier**, vérifier la série et le **Titre du chapitre**, puis confirmer avec **Publier le chapitre**. Cette action utilise la version enregistrée sur le compte. Le même menu permet de publier les modifications, de gérer une sortie programmée ou de retirer et remettre en ligne un chapitre.

Le **Titre du chapitre** est indépendant du titre de la série et du nom du brouillon. À la première publication, le formulaire propose le nom du brouillon. Lors d’une mise à jour, il reprend le titre public. Une sortie programmée conserve le titre choisi au moment de la programmation.

Pendant l’envoi, choisir **Réduire** pour continuer à naviguer et ajouter d’autres chapitres à la file. Une série marquée **En création** peut déjà recevoir la suite. Le panneau **Publications** affiche les étapes et donne accès aux chapitres publiés. Les envois se font un par un. En cas d’échec, les chapitres suivants de la même série attendent une reprise avec **Réessayer** ou le retrait du chapitre en échec. Les autres séries continuent. Garder l’onglet ouvert sans le recharger jusqu’à la fin des envois.

Si seul le titre change, **Mes créations** et l’atelier enregistrent une nouvelle révision dans Convex en conservant l’archive R2 et la miniature privée. L’historique permet de retrouver le titre précédent. Le titre du brouillon ou de la version consultée prévaut sur celui de l’archive jusqu’à la prochaine sauvegarde complète.

Lors d’une sauvegarde complète, le navigateur envoie l’archive à R2 et indique à Convex la longueur du manifeste JSON en octets. Convex demande au Worker les quatre octets d’en-tête et le manifeste dans une seule lecture. Si le client omet la longueur, Convex lit d’abord l’en-tête. Le serveur compare la longueur réelle à celle reçue, limite le manifeste à 2 Mio et vérifie que la taille des images déclarées correspond au reste de l’archive. La validation ne transfère aucune des images du brouillon à Convex.

Les aperçus, les comparaisons, les miniatures privées et la publication réutilisent une copie IndexedDB synchronisée du même compte, du même projet et de la même archive. Après un renommage, `archiveRevision` indique depuis quelle révision les pages sont inchangées. En l’absence de copie compatible, le navigateur télécharge l’archive depuis R2. Les retouches locales non synchronisées restent accessibles dans l’atelier.

Déployer le schéma, les index et les fonctions Convex avant le frontend. Chaque nouvelle version conserve sa source et son rendu dans le stockage. Les anciennes publications sont intégrées à l’historique à la demande. Lorsque la source ne peut plus être identifiée, la restauration récupère uniquement les images, dans les limites du format du projet.

### Sauvegarder et organiser les projets

- Dans l’atelier, **Exporter → Projet modifiable (.comic)** enregistre les pages, les calques, les images, le scénario et les réglages de lecture. **Ouvrir un projet → Importer .comic** crée un brouillon local indépendant de la série et du compte d’origine. La limite est de 100 pages et 80 Mio. L’historique, les conversations et les publications restent sur le compte.
- Dans **Mes créations**, le menu **⋯** permet de dupliquer le dernier brouillon enregistré sur le compte, d’archiver le projet ou de le déplacer vers la corbeille. Une copie démarre en privé. Une archive conserve la visibilité du chapitre. Annuler la programmation avant d’archiver une sortie prévue.
- La corbeille retire le chapitre du catalogue et annule sa programmation. La restauration conserve le chapitre hors ligne. La suppression définitive retire aussi les versions, les conversations du projet et les commentaires du chapitre. Les fiches partagées de la série restent disponibles. Il n’y a pas de vidage automatique.
- Pour un projet local, ouvrir **Ouvrir un projet → Brouillons → Gérer les brouillons de cet appareil**. Fermer l’onglet du brouillon avant de le déplacer.
- Dans le menu de la série, **Modifier la série** donne accès au titre, au résumé, aux tags, au statut, au rythme de parution et à la couverture. **Revenir au chapitre** rétablit la couverture automatique. Le format de lecture peut changer tant que la série n’a ni chapitre, ni brouillon enregistré, ni sortie programmée. Les notes restent privées.
- La publication des planches reprend le sens de lecture et **Première page seule**. Pour un ancien chapitre dont le brouillon correspond à la version publique, choisir **Synchroniser la lecture** dans le menu du projet. Si le brouillon a changé, vérifier les pages avant de publier les modifications.

### Modération et fermeture du compte

Les auteurs peuvent modifier et supprimer leurs nouveaux commentaires. Les commentaires historiques sans identifiant restent signalables et modérables. Le nom affiché ne permet pas d’attribuer un message à un compte.

Dans **Paramètres → Modération**, chaque créateur peut classer les signalements de ses chapitres ou retirer un commentaire. Pour donner accès à l’ensemble des signalements, définir sur **Convex** la variable facultative `MODERATOR_USER_IDS` avec les identifiants Better Auth séparés par des virgules. Sans cette variable, seuls les créateurs concernés reçoivent les signalements. Le blocage masque les commentaires du membre pour la personne qui le bloque et lui interdit de commenter ses chapitres. La même rubrique permet de le débloquer.

Dans **Paramètres → Profil → Supprimer le compte**, les trois catégories de contenus sont conservées par défaut. Cocher celles à retirer. La fermeture fait perdre l’accès aux projets privés. Les publications conservées restent dans leur état de visibilité. La suppression des publications inclut les séries et les discussions de leurs chapitres. Les brouillons uniquement locaux restent sur l’appareil.

Le proxy d’authentification doit transmettre l’en-tête `X-Trame-Closure` à Better Auth. Le serveur rattache le choix à l’identifiant de session et lance les retraits par lots après la suppression effective du compte. Déployer le schéma, les index et les fonctions Convex avant de mettre cette interface en ligne.

## Consulter le tableau de bord des créateurs

Dans **Mes créations → Tableau de bord**, le créateur connecté retrouve les statistiques de ses chapitres en ligne sur 7, 30 ou 90 jours, journée UTC en cours incluse. Le classement par vues propose aussi les totaux depuis la publication.

- Une image chargée et visible ouvre une lecture par chapitre et par navigateur sur 24 heures, pour les invités comme pour les membres. Les anciens lecteurs qui transmettent uniquement une vue restent exclus des taux de progression.
- La fin de lecture correspond au bas de la dernière image affiché à l’écran. Le taux de passage mesure, parmi les lectures terminées avec une suite disponible, celles qui ont ouvert le chapitre public suivant dans cette même fenêtre de 24 heures.
- Pour chaque lecture inachevée, le nettoyage horaire comptabilise un arrêt sur la page ou la tranche de webtoon la plus avancée atteinte en 24 heures. Les résultats restent attribués au jour de début. Les positions correspondent à la version lue.
- Les nouveaux abonnés sont les comptes qui ont commencé à suivre le profil pendant la période et qui le suivent toujours.

Déployer le schéma et les fonctions Convex avant le nouveau lecteur. Le nettoyage existant `comicViews.clearExpired` supprime les clés de visite après 24 heures et conserve 90 jours de compteurs quotidiens. L’historique quotidien commence à la première vue mesurée. Aucune migration ne peut reconstituer les dates des vues antérieures à partir des anciens totaux.

## Créer un projet

Depuis l’accueil, **Créer un projet** ouvre la vue **Nouveau projet** dans l’atelier. Le raccourci **Créer → Projet sans série** de **Mes créations** mène au même endroit. Dans l’atelier, utilisez **Nouveau projet** ou le **+** de la section **Projets**.

Choisissez **Planches** ou **Webtoon**, puis votre point de départ. Chaque choix ouvre un nouveau brouillon sur cet appareil. Vous pouvez commencer sans compte et donner un titre au projet plus tard.

- **Écrire dans Trame** ouvre l’onglet **Chapitre** avec le panneau **Scénario du chapitre** déplié. Notez une idée, collez un scénario ou organisez vos cartes. **Terminer** affiche le canevas.
- **Page blanche** ou **Webtoon vierge** ouvre directement le canevas. Glissez vos dessins sur la page ou cliquez sur **Importer des images**. En webtoon, **Importer un chapitre** permet aussi de charger une suite d’images.

**Créer à partir d’un exemple** ouvre directement sur le canevas un nouveau projet avec la première page de *La Cité d’Apex*. Les illustrations, textes et bulles sont modifiables. En format **Webtoon**, la page entière tient dans une seule séquence.

## Naviguer dans l’atelier

**Ouvrir l’atelier** reprend le dernier projet actif. À la première visite ou après fermeture du dernier onglet de projet, l’atelier affiche **Nouveau projet**. **Ouvrir un projet** donne accès aux créations du compte, aux brouillons locaux et à l’import de fichiers. Fermer un onglet conserve le projet dans la liste.

La barre latérale regroupe les conversations de l’agent sous chaque projet ouvert. Cliquez sur un fil pour le reprendre ou sur **Nouvelle conversation** pour écrire dans le projet actif. Faites glisser les projets pour les réordonner. **Ctrl/Cmd + B** affiche ou masque la barre latérale.

Cliquez sur **Projets** ou **Récents** pour replier ou déplier chaque liste séparément. Survolez le titre **Projets** ou accédez-y au clavier pour afficher les deux raccourcis. L’icône des curseurs ouvre **Voir tous les projets** et **+** affiche **Nouveau projet**.

L’état d’enregistrement apparaît sous le titre du projet actif. Survolez un projet ou placez le focus sur sa ligne pour afficher **⋯** et **+**. Le menu **⋯** permet de renommer, configurer, enregistrer, publier ou exporter le projet. **+** ouvre une nouvelle conversation dans ce projet. Sur écran tactile, ces commandes sont directement visibles.

En haut, les onglets donnent accès à la conversation de l’agent, aux **Planches**, à la **Trame** et à l’**Aperçu**. Cliquez sur le titre de la conversation active pour changer de fil ou consulter les archives. Les flèches de navigation parcourent les vues déjà consultées dans le projet. **×** ferme un onglet de travail et **+** permet de le rouvrir ou de démarrer une conversation.

Cliquez sur le chevron à droite de la conversation ou sur **Scinder la vue** pour afficher l’agent à gauche et l’onglet actif à droite. Si vous êtes déjà dans la conversation, l’atelier affiche à droite le dernier onglet consulté encore ouvert. Si tous les autres onglets sont fermés, il rouvre **Planches**.

Le titre du volet gauche reste au-dessus de son contenu quand vous déplacez le séparateur à la souris ou au clavier. Les onglets de droite changent le second volet. Le menu **Options de la vue partagée** permet de changer le volet de gauche ou de permuter les deux vues. En vue complète, cliquez sur le chevron à droite de l’onglet de conversation ou sur **Quitter la vue complète** pour retrouver les deux volets à leur largeur précédente.

Dans **Planches**, les boutons aux deux extrémités de la barre de la page replient et déplient séparément **Pages et calques** et **Propriétés**. Si la place manque, le panneau demandé s’ouvre temporairement par-dessus la planche.

Quand la zone de travail fait moins de 720 px de large, l’atelier affiche une seule vue à la fois. Sur téléphone, le bouton **Afficher les projets** ouvre la navigation.

## Composer une planche dans l’atelier

1. Dans **Ajouter des cases**, choisissez **Case personnalisée**. Partez d’une silhouette, déplacez ses points et utilisez **+** pour ajouter un angle. Un double-clic sur un point le retire. Au clavier, utilisez les flèches et la touche Suppr.
2. Sélectionnez une case ou une image, puis **Découper** dans les propriétés. Choisissez une orientation ou tracez un trait dans l’aperçu. Réglez l’espace et confirmez. Les deux cases restent indépendantes et conservent le même fichier image. **Annuler** rétablit la case initiale en une fois.
3. Utilisez **Ajouter dans la case** pour superposer des images, du texte, des bulles ou des effets. Le contour masque automatiquement ce qui dépasse. Sur un calque, cochez **Autoriser le débordement** pour le faire passer devant le cadre. **Voir la case** permet de revenir au cadre, **Sortir de la case** détache le calque.
4. Pour des calques déjà en place, sélectionnez la case et les calques avec Maj + clic, puis choisissez **Réunir dans une case**. Vous pouvez aussi glisser un calque dans une case déjà groupée depuis la liste des calques.
5. Les boutons **Ajouter une onomatopée** et **Effets et trames** de la barre d’outils ouvrent les galeries. Si une case est sélectionnée, décochez **Limiter à la case sélectionnée** pour créer sur la page entière. Un double-clic sur le résultat rouvre les réglages.

Dans **Onomatopées**, le menu **Exemples** regroupe les modèles par format (BD, comics, manga, webtoon) et par univers (jeunesse, fantasy, horreur, science-fiction). Choisissez une vignette pour reprendre son texte et son style. Dès que vous écrivez votre propre son, **Garder mon texte** se coche automatiquement. Décochez cette option pour reprendre le texte du prochain exemple.

### Organiser le livre et les doubles pages

1. À côté du nom de la page, cliquez sur **Vue d’ensemble**. Le **Chemin de fer** affiche toutes les miniatures et signale les pages vides. Glissez une page pour la déplacer ou cliquez dessus pour l’ouvrir. Au clavier, placez le focus sur sa poignée, appuyez sur **Espace**, déplacez-la avec les flèches et confirmez avec **Espace**. Le bouton **Annuler** rétablit l’ordre précédent.
2. Ouvrez le menu **⋯** du projet ou du chapitre dans la barre latérale, puis **Paramètres du projet**. Choisissez **Gauche à droite** ou **Droite à gauche**. Activez **Première page seule** pour associer les pages 2 et 3, puis 4 et 5. Sans cette option, les paires commencent aux pages 1 et 2. Ces réglages sont aussi disponibles dans le chemin de fer et sont enregistrés avec le projet.
3. Cliquez sur l’icône du livre ouvert en haut du canevas pour basculer en **Double page**. Cliquez sur l’une des deux planches pour y travailler. Les flèches passent d’une paire à l’autre. Une page sans vis-à-vis reste seule. Pour les webtoons, le chemin de fer organise les séquences et la lecture reste verticale.
4. **Importer un panorama** cadre la même image sur les deux pages et place un calque modifiable au-dessus de chaque pile. Le trait central indique la reliure. Une seule annulation retire les deux calques. Ils restent ensuite indépendants si vous les recadrez ou réorganisez les pages.
5. **Aperçu** reprend la disposition du canevas. En lecture de droite à gauche, la flèche gauche avance. **Exporter → Double page PNG** assemble les deux planches sans le repère. Le PDF garde les pages individuelles dans leur ordre logique et indique au lecteur le sens de lecture et la disposition en double page si elle est active. Certains lecteurs PDF ignorent ces préférences.

### Écrire le scénario et les dialogues

Dans la barre du haut de l’atelier, ouvrez **Trame**, à côté d’**Aperçu**. Les onglets **Série**, **Chapitre** et **Pages et dialogues** permettent de passer de l’intrigue générale aux répliques d’une page. Dans **Références IA**, choisissez ce que l’agent reçoit avec vos messages.

**Rattacher un projet à une série.** Dans un brouillon indépendant, cliquez sur **Rattacher à une série** à côté d’**Exporter** (icône de maillons sur petit écran). Sélectionnez une série du même format ou choisissez **Créer une série** et saisissez son titre. Le projet reste ouvert et privé. Si la série n’a pas encore de trame, celle de l’onglet **Série** est reprise. Un brouillon local reste sur cet appareil, sauf si vous cochez **Enregistrer aussi le projet sur mon compte**.

Dans **Série**, écrivez les règles du monde, le point de départ et le ton du récit dans **Univers**. Décrivez les protagonistes dans **Personnages** et le rendu graphique dans **Styles**. Sur mobile, touchez le nom d’une rubrique au-dessus des cartes pour l’ouvrir. Vous pouvez replier le volet pour agrandir la trame.

Par exemple, « Dans cette ville, chaque mensonge efface un souvenir » va dans **Histoire et univers**. « Au chapitre 3, Iris ment à son frère » va sur une carte de la série. Écrivez la scène détaillée dans **Chapitre** et les répliques dans **Pages et dialogues**. Une fois la scène dessinée, la **Mémoire narrative** peut reprendre la planche.

Utilisez **Résumé de l’intrigue** dans **Série** ou **Scénario du chapitre** dans **Chapitre** pour déplier le panneau d’écriture à droite sur ordinateur et en bas sur mobile. Le rappel replié dans **Pages et dialogues** modifie le même scénario. Le passage entre les onglets conserve la sélection de chaque trame. Quand une carte est sélectionnée, les repères de la série se replient. Cliquez sur une rubrique pour la rouvrir. Sur mobile, la trame se recentre si le volet masque la carte.

Si le chapitre contient une seule page vierge et aucune carte, vous pouvez transformer le scénario en scènes. Séparez les paragraphes par une ligne vide. Trame indique le nombre de scènes avant le découpage. Cliquez sur **Créer une scène** ou **Créer … scènes** pour associer chaque paragraphe à une carte et à une page ou séquence. **Annuler** retire le découpage et conserve le scénario. Les notes de scène se déplient au-dessus du canevas et se modifient dans **Trame**.

Le compteur de **Références IA** reprend celui de la conversation pour le prochain message. Dans **Série**, les mentions **Jointe** et **Non jointe** indiquent l’état de chaque fiche dans cette conversation. Choisir un personnage dans une scène ou une bulle ne change pas ce réglage. Le nom peut toujours apparaître dans les extraits du récit. Les **apparitions** sous une fiche regroupent les cartes de la série et du chapitre ainsi que les pages du chapitre où ce nom a été attribué à une réplique. Un nom libre reste possible.

**Changer de chapitre.** En haut de **Trame**, le numéro et le titre indiquent le chapitre ouvert. Utilisez les flèches pour passer au chapitre précédent ou suivant, ou cliquez sur le titre pour en choisir un dans la liste. Depuis **Pages et dialogues**, vous restez dans cette vue. Chaque projet ouvert conserve le zoom et la position de sa trame pendant la session.

Sans série, les brouillons créés à la suite les uns des autres par l’agent restent accessibles dans ce sélecteur sur le même appareil et avec le même compte. L’onglet **Série** permet de préparer l’intrigue sans créer de série sur le compte. Pour associer le projet ouvert à une série existante ou en créer une, utilisez **Rattacher à une série**.

Pour un projet rattaché, le sélecteur propose aussi **Nouveau chapitre**. Depuis **Série**, double-cliquez sur une carte avec un **Chapitre prévu** pour l’ouvrir. Si plusieurs brouillons correspondent au prochain numéro, choisissez-en un dans la liste.

1. Dans **Série**, écrivez le scénario global et créez un fil de couleur par intrigue ou par personnage. Sur une carte, indiquez le chapitre prévu ou utilisez **Changer**. **Développer dans le chapitre 3**, par exemple, ouvre ce chapitre puis crée la scène liée à la carte ou retrouve la scène existante. Les indicateurs d’avancement utilisent les chapitres ouverts dans l’atelier. Une carte dont le chapitre n’a pas été chargé garde son numéro sans état supposé.
2. Dans **Chapitre**, reprenez le scénario, développez un événement prévu dans la série ou partez des pages existantes. **Choisir un modèle** donne accès à des structures comme **Fils croisés**. Sur les trames de chapitre et de série, double-cliquez dans le vide pour choisir le type d’une carte sans lien et la placer à cet endroit. Tirez le point coloré d’une carte vers une autre pour les relier, ou relâchez-le dans le vide pour créer une carte déjà reliée. Le même geste fonctionne en deux clics. **Échap** ferme le menu sans rien créer. Dans **Liens**, précisez comment une scène prépare ou provoque la suivante.
3. Sélectionnez une carte et cliquez sur **Suivre le fil** pour relire une branche avec ses dialogues. À une bifurcation, choisissez une suite ou revenez en arrière. La loupe retrouve une carte par son titre, son texte ou son personnage. Dans **Vue d’ensemble**, **À démêler** réunit les indices en suspens, les cartes isolées et les scènes à placer.
4. Associez la carte à une page ou à une séquence webtoon, ou créez-en une sous le sélecteur. **Voir les dialogues de la scène** ouvre la page correspondante. Dans **Pages et dialogues**, les noms des cartes ramènent à la trame. Les corrections des répliques, des textes et des onomatopées apparaissent sur la planche. Le scénario, les notes de scène et les noms de personnages restent hors des planches. La cible à droite d’une réplique sélectionne son calque. Les calques verrouillés restent en lecture seule.

**Contenu des cartes.** Dans **Série** ou **Chapitre**, sélectionnez une carte. Sous **Contenu**, la barre d’outils permet de mettre un passage en gras ou en italique, de le souligner, de le barrer et de créer des listes à puces ou numérotées. Choisissez un style avant d’écrire ou appliquez-le à une sélection. Pour le gras, l’italique et le soulignement, utilisez **Ctrl + B**, **Ctrl + I** et **Ctrl + U** (remplacez **Ctrl** par **⌘** sur Mac). Dans une liste, **Entrée** ajoute une ligne. Sur une ligne vide, **Entrée** termine la liste. Le bouton **Effacer la mise en forme** rétablit le texte brut. **Suivre le fil** conserve les styles. L’export texte conserve les puces et les numéros.

**Taille des cartes.** Sélectionnez une carte et faites glisser un de ses quatre coins. Pour une taille précise, dépliez **Taille de la carte** en bas du panneau et renseignez **Largeur** et **Hauteur**. La flèche à côté des dimensions rétablit la taille par défaut. **Ranger les cartes par fil** espace les cartes selon leurs dimensions.

**Sélection multiple.** Dans **Série** et **Chapitre**, utilisez **Maj + clic** pour ajouter ou retirer une carte. Maintenez **Maj** et tracez un rectangle dans le vide pour ajouter toutes les cartes touchées. Sans clavier, activez **Sélection multiple** à gauche de l’aimant, puis touchez les cartes ou tracez un nouveau rectangle. **Ctrl + A** ou **⌘ + A** sélectionne toute la trame.

Faites glisser une carte sélectionnée pour déplacer l’ensemble. Les repères suivent les bords et le centre du cadre commun. Les cartes conservent leurs écarts et **Annuler** restaure toutes leurs positions en une fois. **Échap** annule le geste en cours ou, au repos, quitte la sélection multiple.

**Repères intelligents.** Dans **Série** et **Chapitre**, déplacez une carte pour aligner ses bords ou son centre sur les cartes visibles. Les repères indiquent les écarts égaux. Pendant le redimensionnement, ils signalent aussi les largeurs et hauteurs identiques. Maintenez **Alt** (**Option** sur Mac) pour ajuster librement la carte. Pour désactiver les repères dans les deux onglets, cliquez sur l’aimant près du zoom. Le navigateur mémorise ce choix.

**Enregistrement.** Le chapitre et les dialogues suivent le brouillon du projet. Les chapitres rattachés à une même série partagent sa trame privée, avec son propre historique. Si le serveur ne gère pas encore cette synchronisation, le bas de la fenêtre indique que la trame est partagée sur cet appareil uniquement, dans le navigateur et pour le compte en cours. Avant le rattachement, la trame de série reste dans le projet. Quand la trame partagée est vide, **Importer la trame locale** permet de reprendre ces notes. **Exporter (.txt)** télécharge la série depuis l’onglet **Série**, ou le chapitre avec toutes les pages depuis **Chapitre** et **Pages et dialogues**.

**Écrire avec l’agent.** **Vérifier la cohérence avec l’IA**, **Explorer des pistes** et **Dialogues IA** préparent un message modifiable. Avant de l’envoyer, ouvrez **Références** pour lire les extraits choisis d’après votre demande, la page active et les liens entre les cartes. Citez une page ou un chapitre précis pour les cibler. Vous pouvez désactiver le partage de la trame pour chaque conversation, indépendamment de la mémoire narrative. [Écrire dans Trame depuis la conversation](#écrire-dans-trame-depuis-la-conversation) détaille les outils de lecture et les propositions de l’agent. Sur les serveurs qui ne conservent pas encore ce réglage, le choix vaut pour la session. Si le serveur ne prend pas en charge les extraits séparés, vous pouvez prévisualiser le texte ajouté au message et à son historique. **Garder comme idée du chapitre** transforme une réponse textuelle en carte.

### Régler une image

Sélectionnez un calque image et ouvrez **Propriétés → Réglages de l’image**. Déplacez un curseur ou saisissez une valeur pour la luminosité, le contraste, la saturation, la teinte ou le flou. **Niveaux** permet de fixer les points noir et blanc. L’interrupteur **Noir et blanc** retire les couleurs.

Cliquez sur **Original** pour comparer, puis cliquez de nouveau pour revenir au résultat. La flèche de réinitialisation efface les réglages du calque en une seule opération annulable. Le projet garde l’image source intacte et applique les réglages aux aperçus et aux exports.

### Prélever et réutiliser des couleurs

1. Ouvrez un champ de couleur dans les propriétés ou dans les réglages d’un effet. Choisissez une nuance, saisissez son code hexadécimal ou cliquez sur **Pipette** pour prélever une couleur sur la page ou la séquence active. Les flèches déplacent la pipette d’un pixel, **Maj** accélère le déplacement et **Entrée** valide le prélèvement.
2. Choisissez un nuancier prédéfini ou **Cette page** pour retrouver les couleurs du papier et des calques. L’étoile ajoute la couleur aux favoris. **Nouvelle palette** crée un nuancier nommé à partir de la couleur choisie. Pour le compléter, choisissez une autre nuance puis cliquez sur **Ajouter cette couleur**.
3. Cliquez sur **Appliquer** pour modifier la planche ou appuyez sur **Échap** pour fermer le sélecteur. Les palettes personnelles, les favoris et les huit dernières couleurs appliquées sont disponibles entre projets dans ce navigateur, séparément pour chaque compte et pour le mode invité.

### Copier des calques entre pages et projets

1. Sélectionnez un calque, une case ou un groupe. Utilisez Maj + clic pour en sélectionner plusieurs. Copier le cadre d’une case inclut tout son contenu. Pour copier une bulle seule, sélectionnez-la dans la case.
2. Copiez la sélection avec **Ctrl/Cmd + C**. Ouvrez la page ou la séquence de destination dans le projet actuel ou choisissez un autre projet dans la barre latérale puis ouvrez **Planches**.
3. Collez avec **Ctrl/Cmd + V**. Les copies apparaissent au premier plan et restent sélectionnées. Si la sélection dépasse les dimensions d’un autre format, elle est réduite en conservant ses proportions. **Annuler** retire le collage entier.

Le presse-papiers de l’atelier reste disponible après la fermeture du projet source. Il se vide lorsque vous quittez ou rechargez l’atelier. Dans les champs de texte, les raccourcis conservent leur fonction habituelle.

### Sélectionner des calques superposés

- **Cliquez dans une case** pour la sélectionner en orange. Faites-la glisser pour déplacer son contenu avec elle.
- **Double-cliquez ou touchez deux fois** un élément pour le sélectionner. Si plusieurs calques se superposent à cet endroit, choisissez une miniature dans la liste. Survolez une ligne pour repérer le calque dans la case. **Alt + clic** permet aussi de les parcourir.
- **Le contour bleu** désigne le calque actif. La case reste visible en pointillés orange et le reste de la planche s’assombrit. Glissez le calque pour le déplacer seul ou utilisez **Modifier** pour accéder à ses réglages.
- **La barre flottante** indique le nombre de calques de la case. Ouvrez cette liste pour sélectionner, masquer ou verrouiller un élément. Déverrouillez les calques avant de déplacer toute la case.
- **Glissez une ligne vers le haut** pour placer le calque devant les autres, ou vers le bas pour le placer derrière. Sur écran tactile, faites un appui long avant de glisser. Au clavier, placez le focus sur la poignée, appuyez sur Espace, déplacez le calque avec ↑ ou ↓ et validez avec Espace. Échap annule le geste.
- **Échap**, un clic à l’extérieur ou le bouton **Case** ramènent au cadre. Vous pouvez aussi saisir directement son bord ou utiliser le fil d’Ariane au-dessus du canevas.

## Créer et publier un webtoon

Dans l’atelier, choisir **Nouveau projet → Webtoon**. Pour partir d’une BD, **Adapter en webtoon** crée un brouillon local distinct. Choisir le sens de lecture ou conserver les planches entières. Le découpage utilise les espaces entre les calques et préserve les groupes. Les cases déjà fusionnées dans une seule image restent ensemble.

- **Importer un chapitre** trie les fichiers par ordre naturel de leurs noms. Si le brouillon contient déjà des séquences, choisir de les remplacer, d’ajouter les nouvelles à la suite ou de créer un chapitre distinct. Les images longues sont découpées en séquences qui partagent le même original. La largeur est fixée à 1 080 px. Un projet contient jusqu’à 100 séquences de 4 000 px de haut au maximum, avec jusqu’à 1 600 px d’espace après chacune.
- Régler les espaces dans les propriétés ou avec la poignée au bas de la séquence. Le repère d’écran et **Aperçu** permettent de contrôler le rythme. La couverture 5:7 commence sur la séquence choisie et peut inclure le début des suivantes.
- **Exporter** propose une archive ZIP de JPEG numérotés de 1 280 ou 2 160 px de haut au maximum. La publication sur Trame utilise la seconde limite et affiche les images bord à bord. Le projet et l’envoi de publication sont chacun limités à 80 Mio, avec 5 Mio par image publiée.
- Dans **Mes créations → Mes séries**, créer la série au format Webtoon puis ouvrir le prochain chapitre. Le statut et le rythme de parution sont publics. Le texte privé **Histoire et univers** se rédige dans **Trame → Série** et s’active par conversation. Une option par message permet de joindre les résumés des cinq derniers chapitres publics précédents et la dernière image disponible.
- Pour une série existante, choisir une heure locale de sortie au moment de publier. La programmation conserve le rendu validé. La numérotation suit l’ordre des publications, même en cas de changement de saison. Pour modifier le rendu ou la date, annuler depuis **Sorties prévues**, puis reprogrammer.
- La vue liste des projets indique les lectures connectées commencées, à mi-parcours et terminées. Une lecture commence quand le marque-page de la série passe à un autre chapitre. Revenir au même chapitre après en avoir lu un autre peut compter une nouvelle lecture. Les visiteurs déconnectés conservent leur position localement. Les suggestions utilisent le genre du dernier webtoon public trouvé parmi les douze marque-pages récents du compte.

Déployer les fonctions et les index Convex avant le frontend. Les projets et les séries existants sans indicateur `webtoon` restent au format planches. Si le catalogue de séries n’a jamais été initialisé, suivre la procédure de préparation des tris et filtres ci-dessous.

### Importer les trois séries de démonstration en développement

Depuis `packages/backend`, lancer `bun collection/render-webtoons.ts` et ouvrir le lien local affiché. Le navigateur produit les couvertures et les chapitres avec les polices et le rendu de l’atelier. Le terminal indique ensuite le dossier temporaire à utiliser.

```sh
bun collection/import.ts --check --webtoons "<dossier>"
bun collection/import.ts "<ID Better Auth>" "<nom du compte>" --webtoons "<dossier>"
```

La première commande contrôle les fichiers sans les envoyer. La seconde vérifie le compte et crée trois séries avec une publication publique et un projet modifiable par chapitre. Sur un compte qui possède déjà les trois séries, elle ajoute uniquement les suites manquantes, dans l’ordre des chapitres. Elle refuse les numéros déjà pris et les séries attribuées à un autre compte. Les anciennes adresses `/webtoons/$slug` redirigent vers le lecteur commun `/publications/$publicationId`.

## Rattacher les anciennes BD aux séries

Après la mise à jour des fonctions Convex sur un déploiement qui contient des BD indépendantes, lancer cette commande depuis `packages/backend`.

```bash
bunx --bun convex run comics/migrateSeries:linkStandaloneChapters
```

Relancer la commande tant que `hasMore` vaut `true`. Chaque passage traite jusqu’à 32 BD et conserve leurs dates, leurs liens et leurs interactions.

## Préparer les tris et les filtres de la page Découvrir

Sur chaque déploiement qui contient déjà des séries, lancer cette commande depuis `packages/backend` après la mise à jour des fonctions Convex et avant de publier le frontend. **La relancer une fois pour les filtres par statut et nombre de chapitres, même si les tags ont déjà été indexés.**

```bash
bunx --bun convex run comicSeries:backfillCatalog
```

La commande met à jour le catalogue et les compteurs par lots de 32 séries publiques, sans doublons, et programme automatiquement la suite. Les anciens genres reconnus sont aussi indexés comme tags. Pendant la reprise, les compteurs peuvent nécessiter la lecture des séries publiées. Les publications, les changements de visibilité, de statut ou de tags, les lectures et les suivis actualisent ensuite les classements dans la même transaction.

Pour activer le filtre par pages et les tags populaires sur des données existantes, attendre la fin de la reprise du catalogue, puis lancer **une fois** cette commande depuis `packages/backend`, même si les tags ont déjà été indexés.

```bash
bunx --bun convex run comicTags:backfill
```

Elle traite les publications par lots de 32, programme les lots suivants et marque les chapitres traités pour éviter tout double comptage. Attendre la fin des lots avant de publier le frontend. Cette opération lit les publications existantes et initialise les totaux de pages et de lectures récentes des séries. Les changements de visibilité et les nouvelles publications mettent ensuite ces totaux à jour au fil de l’eau.

Pour accélérer l’annuaire sur un déploiement qui possède déjà des compteurs de tags ou de lectures, exécuter une fois la commande suivante depuis `packages/backend` après la mise à jour des fonctions Convex. Si les deux reprises précédentes sont déjà terminées, seule cette commande est nécessaire.

```bash
bunx --bun convex run comicTags:backfillTotals
```

La commande additionne les effectifs des groupes de tags par lots de 128, programme la suite automatiquement et peut être relancée sans doublon. Elle conserve les compteurs de séries déjà calculés et retire les anciens totaux de popularité répartis sur 16 documents. Elle ne relit ni les séries ni les chapitres et laisse intactes les lectures. Pendant la reprise, l’annuaire continue à compter les séries à partir du catalogue.

Pour réparer uniquement les liens manquants vers les compteurs sur un catalogue à jour, la commande suivante traite jusqu’à 64 séries par transaction et programme automatiquement la suite. Elle ne met pas à niveau les groupes déjà associés à une série.

```bash
bunx --bun convex run comicSeries:backfillTagCombinations
```

Dans **Découvrir → Séries → Filtres**, le statut et les bornes inclusives de chapitres et de pages sont validés ensemble avec « Appliquer ». Une série sans statut est considérée en cours. Les paramètres `statut`, `minChapitres`, `maxChapitres`, `minPages` et `maxPages` permettent de partager la sélection. Deux bornes identiques recherchent un nombre exact. Le total de pages additionne les planches des chapitres publics de la série. Ce filtre exclut les webtoons car leur découpage technique ne correspond pas à des pages.

Dans la barre de recherche, chaque tag choisi apparaît sous forme de pastille. La croix retire une pastille. Quand le champ est vide, Retour arrière retire la dernière. La flèche ou la touche Entrée ouvre les séries correspondantes dans **Découvrir**.

Les filtres avancés restent accessibles dans **Découvrir** et par saisie directe. Une fois la commande complète, appuyer sur Espace la transforme en pastille. Cette recherche sélectionne les séries d’action et d’aventure en cours et exclut le tag « Horreur ».

```text
tag:Action tag:Aventure -tag:Horreur statut:"En cours" chapitres:>=1 pages:>=5
```

Les tags inclus doivent tous être présents. Utiliser des guillemets pour les tags en plusieurs mots. Les comparaisons acceptent `<`, `<=`, `=`, `>=` et `>`. Les filtres sont interprétés dans le navigateur avant validation.

La page **Collections** (`/tags`) est accessible depuis le panneau « Filtrer par tags » de **Découvrir**, à l’ouverture de la recherche à droite de « Tags les plus utilisés » et dans le pied de page. Elle regroupe les séries publiques par tag. Chaque tag utilisé possède une page dédiée, par exemple `/tags/action`, référencée dans le sitemap. Les tags inconnus ou sans série publique renvoient une erreur 404. Les [descriptions des tags](apps/web/src/lib/seo/tag-descriptions) sont classées par catégorie. Chaque texte apparaît sous le titre de la page, dans les métadonnées de référencement et de partage et dans les données structurées. Lors de l’ajout d’un tag, rédiger une description originale de 165 caractères au maximum pour éviter sa troncature.

Après la reprise, l’annuaire lit le nombre de séries par tag dans un document de `tagTotals`. Toute modification des tags ou de la visibilité d’une série met à jour ces nombres dans la même transaction.

Le classement populaire attribue les lectures publiques des sept derniers jours à chacun des tags actuels de la série. La première visite de `/tags` lit les compteurs des séries actives par lots de 512 et enregistre le classement complet dans un document de `weeklyTagCache`. Ce résultat, même vide, est partagé pendant six heures à compter de la fin du calcul. Les visites suivantes ne prolongent pas cette durée. Seule la première visite après expiration relance le calcul. Le survol du lien, une nouvelle lecture et son expiration sept jours plus tard ne modifient pas le cache.

Un verrou réserve le calcul à une seule visite. Les autres visiteurs attendent jusqu’à environ trois secondes avant de recevoir le dernier classement disponible. Si le calcul échoue, l’annuaire conserve le dernier résultat et la visite suivante peut réessayer. En cas d’interruption brutale, le verrou expire après une minute. Les compteurs de séries restent indépendants de ce délai.

Chaque paire identifiant de tag et compteur occupe huit octets dans les deux tables. La clé des tags et le format binaire sont persistants. Toute modification de ces règles ou tout renommage de tag en base nécessite une migration des totaux et une invalidation du cache.

Une série accepte les tags distincts de la [liste commune](packages/backend/series-tags.ts). Le catalogue conserve une entrée par tag et une sans tag pour les six tris. Convex utilise les index de statut, de chapitres et de pages quand le tri le permet. Pour les autres tris, il peut parcourir plusieurs lignes du catalogue avant de remplir une page. Il vérifie le format, le statut, le nombre de pages et de chapitres sur ces lignes avant de charger les fiches et de vérifier les tags restants.

Pour une plage de chapitres triée par date, la requête commence par vérifier quelques lignes de l’index des chapitres. Si les résultats sont nombreux, elle parcourt aussi le classement chronologique. Chaque date écartée fait avancer la recherche par chapitres. Dès que la page est remplie ou que tous les candidats sont connus, la lecture du classement s’arrête. Les séries de même longueur sont déjà classées par date dans l’index des chapitres, ce qui permet de fusionner les groupes à la demande. Les deux parcours utilisent le même curseur de date, y compris en cas d’égalité. Les plages de pages triées par date utilisent le même mécanisme avec les index de pages. Quand les deux filtres sont actifs, la requête avance dans les deux index. Elle peut ainsi s’arrêter dès que le critère le plus restrictif donne tous ses candidats.

Chaque tag indique le nombre de séries publiques qui le portent parmi les résultats du filtre actuel. Les compteurs tiennent compte du statut, du nombre de chapitres publics, du total de pages, du format, des inclusions et des exclusions. Sur mobile, ils suivent la sélection des tags avant validation. Les tags sont classés par nombre total de séries publiques dans chaque catégorie pour conserver leur position pendant la sélection. Les créateurs gardent accès à toute la liste.

Si la première page des séries récentes sans filtre contient tout le catalogue, Découvrir garde cet abonnement et filtre les cartes, les nouveautés et les compteurs dans le navigateur. Pour un catalogue paginé, Convex continue à chercher les cartes. Le panneau s’abonne à `comicSeries:tagCombinations` par pages de 256 groupes indépendantes des filtres. Une fois toutes les pages reçues, le navigateur refait les calculs à chaque sélection.

La table `seriesTagCombinations` regroupe les séries publiques par ensemble de tags, format, statut, nombre de chapitres publics et total de pages. Chaque série avec des tags contribue à un seul groupe. Un changement de ces critères actualise les groupes concernés dans la même transaction, y compris à la publication d’un chapitre. Les vues et les mentions « J’aime » ne modifient pas ces compteurs. Si chaque série a une combinaison différente, le premier chargement peut comporter autant de groupes que de séries, sans les titres, résumés, identifiants ni couvertures.

La recherche principale propose les cinq tags les plus utilisés à l’ouverture, puis les tags correspondant à la saisie. Elle utilise les mêmes totaux sans filtre que l’annuaire et le sitemap via `comicSeries:tagCounts`. Dès la première pastille, elle s’abonne à `comicSeries:tagCombinations`. Tant que la barre reste ouverte avec une sélection, le navigateur recalcule les tags associés et leurs compteurs à partir des mêmes groupes. La saisie libre continue de chercher les séries, les chapitres et les créateurs dans tout le catalogue.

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

Une série ou un créateur doit avoir au moins un chapitre public pour figurer dans les résultats. Les publications, les imports et les changements de visibilité actualisent les index et le titre du dernier chapitre public du créateur dans la même transaction.

Lorsqu’un créateur modifie son nom dans les paramètres de son compte, Better Auth synchronise le nom public et sa forme normalisée dans la même transaction. Le changement s’applique sans nouvelle publication et conserve les liens vers le profil.

## Générer les miniatures du catalogue et de la recherche

Déployer le Worker de fichiers avec les liaisons `FILES` et `IMAGES` avant les fonctions Convex. À la publication et à l’import, Convex envoie une requête signée au Worker. Celui-ci lit la couverture dans R2, utilise Cloudflare Images pour générer les formats manquants et les écrit en WebP dans R2. Seules les métadonnées reviennent à Convex. Ces opérations consomment des transformations Images.

Les cartes du catalogue utilisent le format de 720 × 1 440 px maximum, adapté aux écrans haute densité. La recherche utilise le format de 160 × 224 px maximum. Les proportions sont conservées sans agrandir les petites images. Une série et un chapitre qui partagent la même couverture réutilisent les deux fichiers. Le carrousel, les fiches détaillées et le lecteur gardent les originaux.

Lors d’une republication, une couverture de même taille et de même empreinte SHA-256 conserve ses miniatures. En cas de remplacement, la mutation vérifie les deux formats dans les index des chapitres et des séries avant de retirer une ancienne miniature de `thumbnails/catalog/`. Seule la perte de la dernière référence déclenche la suppression de l’objet R2 après validation de la transaction. Les couvertures originales et l’historique sont conservés.

Pour un catalogue existant, y compris si les miniatures de recherche ont déjà été générées, déployer le schéma et les fonctions Convex puis lancer la commande suivante depuis `packages/backend` sur le déploiement concerné.

```bash
bunx --bun convex run comics/thumbnailWorker:backfill
```

Le premier lot lance automatiquement les suivants, par groupes de 16 chapitres puis de 16 séries. La commande peut être relancée, seuls les formats manquants sont générés. Les cartes affichent la couverture d’origine en attendant leur miniature.

Les avatars de recherche sont des WebP carrés de 112 pixels. Ils sont générés à la première publication et à chaque changement de photo, à partir des envois sur Trame ou des photos Google et GitHub. Le navigateur peut afficher directement les autres URL de profil, sauf celles du stockage de fichiers Convex. Les profils sans photo gardent leur initiale.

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

Chaque nouvelle vue est dédupliquée par navigateur et par chapitre sur 24 heures. Convex la retire du total hebdomadaire après sept jours à partir du seul identifiant du chapitre. Passer un chapitre en privé retire ses vues des deux classements. Le remettre en ligne rétablit les vues qui entrent encore dans chaque période.

## Dépannage

### « A provided trusted origin is invalid »

Vérifier que `SITE_URL` est définie **sur le déploiement Convex utilisé par l’application**, et pas seulement dans un fichier local :

```bash
cd packages/backend
bunx --bun convex env get SITE_URL
bunx --bun convex env set SITE_URL http://localhost:3001
cd ../..
```

Rafraîchir ensuite l’application à l’adresse `http://localhost:3001`.

### « Object is missing the required field from » lors de l’inscription

L’expéditeur transmis à l’action d’envoi provient de `EMAIL_FROM`. Vérifier que cette variable est renseignée sur Convex, ainsi que `RESEND_API_KEY`. Le champ `from` doit rester obligatoire.

Une fois la configuration corrigée, utiliser la page `/verify-email` pour demander un nouvel email de vérification si le compte a déjà été créé.

### « Could not find a declaration file for module react/jsx-runtime »

Le backend utilise du JSX pour les emails. Il déclare donc `@types/react` dans ses dépendances de développement. Relancer `bun install` à la racine si ces types ne sont pas installés.

Pour vérifier uniquement le TypeScript du backend, depuis la racine :

```bash
bunx --bun tsc --project packages/backend/convex/tsconfig.json --noEmit
```

## Structure du projet

```text
trame/
├── apps/web/             # Frontend React + TanStack Start
├── packages/backend/    # Fonctions, authentification et schéma Convex
├── packages/config/     # Configuration TypeScript partagée
└── packages/env/        # Validation des variables du frontend
```

## Commandes utiles

À exécuter depuis la racine du dépôt :

| Commande             | Description                                                  |
| -------------------- | ------------------------------------------------------------ |
| `bun install`        | Installer les dépendances du monorepo                        |
| `bun run dev:setup`  | Configurer le projet Convex lors de la première installation |
| `bun run dev`        | Lancer le frontend et le backend en développement            |
| `bun run dev:web`    | Lancer uniquement le frontend                                |
| `bun run dev:server` | Lancer uniquement le backend Convex en développement         |
| `bun run build`      | Construire l’application pour la production                  |

## Documentation

- [Convex et Better Auth avec TanStack Start](https://labs.convex.dev/better-auth/framework-guides/tanstack-start)
- [Variables d’environnement Convex](https://docs.convex.dev/production/environment-variables)
