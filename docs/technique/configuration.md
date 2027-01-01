# Configurer Trame et ses services

[← Documentation de Trame](../../README.md#documentation)

Pour essayer l’atelier en mode invité, configurez les deux URL du frontend et les trois variables d’authentification du [premier démarrage](../../README.md#installation-et-premier-démarrage). Ajoutez les autres services en fonction des usages à tester.

## Où configurer les variables ?

| Emplacement | Usage |
| --- | --- |
| `packages/backend/.env.local` | Configuration locale de la CLI, notamment le déploiement ciblé par `CONVEX_DEPLOYMENT` |
| `apps/web/.env` | URL Convex du frontend et origine publique de Trame |
| Variables du déploiement Convex | Authentification, Resend, OAuth, R2, IA et abonnements |

**Convex ne copie pas automatiquement les variables des fichiers `.env` locaux.** Définissez les variables du backend sur le déploiement concerné, avec la CLI ou le tableau de bord Convex.

Les fichiers `.env` locaux sont ignorés par Git. Copiez uniquement les URL nécessaires dans le frontend. Les variables `VITE_` sont accessibles dans le navigateur et ne doivent contenir aucun secret.

### URL du frontend

| Variable dans `apps/web/.env` | Valeur | Usage |
| --- | --- | --- |
| `VITE_CONVEX_URL` | `CONVEX_URL` du backend (en `.cloud` sur Convex Cloud) | Requêtes et mutations Convex |
| `VITE_CONVEX_SITE_URL` | `CONVEX_SITE_URL` du même déploiement (en `.site`) | Routes HTTP et authentification |
| `VITE_SITE_URL` | Origine publique de Trame, facultative | [Référencement en production](#référencement-en-production) |

## Authentification avec Better Auth

`SITE_URL` définit l’origine autorisée de l’application. `BETTER_AUTH_URL` définit son URL de base pour l’authentification. En développement, utilisez `http://localhost:3001` pour les deux. En production, renseignez l’origine publique de l’application.

Générez `BETTER_AUTH_SECRET` à la première installation et conservez sa valeur pour les démarrages suivants.

## Connexion Google et GitHub

Créez une application OAuth chez chaque fournisseur souhaité. Ajoutez les identifiants correspondants aux variables du déploiement Convex.

| Fournisseur | Variables                                  |
| ----------- | ------------------------------------------ |
| Google      | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| GitHub      | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |

Configurez également les URL de retour OAuth chez chaque fournisseur en fonction de l’URL de l’application.

## Envoi des e-mails avec Resend

La vérification de l’adresse est obligatoire pour terminer une inscription par e-mail. Pour envoyer le lien de vérification ou réinitialiser un mot de passe, ajoutez ces deux variables sur Convex.

| Variable         | Valeur à renseigner                                                             |
| ---------------- | ------------------------------------------------------------------------------- |
| `RESEND_API_KEY` | La clé API du compte Resend utilisé par Trame                                    |
| `EMAIL_FROM`     | L’expéditeur configuré dans Resend, par exemple `Trame <bonjour@ton-domaine.fr>` |

Depuis `packages/backend`, vous pouvez aussi utiliser `bunx --bun convex env set RESEND_API_KEY` puis `bunx --bun convex env set EMAIL_FROM` et saisir les valeurs à l’invite.

Les e-mails chargent les illustrations de `apps/web/public/email/` depuis `SITE_URL`. Si cette URL pointe vers `localhost`, les messageries externes ne peuvent pas afficher les illustrations. Le texte et le bouton restent visibles.

### Alertes de nouveaux chapitres

Le lecteur [active ses alertes](../guides/lecture.md#recevoir-les-alertes-par-e-mail) pour chaque série suivie.

Les parutions immédiates et programmées utilisent la même file Resend que les messages d’authentification. Seules les adresses vérifiées reçoivent les alertes. Les corrections, les imports et le suivi d’un auteur seul ne déclenchent aucun envoi. Le lien dans l’e-mail ouvre une confirmation publique, sans connexion. Le désabonnement en un clic des messageries fonctionne par POST. Les images et le désabonnement utilisent les actions HTTP Convex. Vérifier que `VITE_CONVEX_SITE_URL` désigne le même déploiement que le backend.

Les deux seuils facultatifs suivants se règlent sur Convex. Ils s’appliquent aux **nouveaux envois d’alertes** et comptent tous les messages mis en file par Trame, y compris les e-mails d’authentification.

| Variable | Valeur par défaut | Période |
| --- | ---: | --- |
| `CHAPTER_EMAIL_DAILY_LIMIT` | 80 | Jour UTC en cours |
| `CHAPTER_EMAIL_MONTHLY_LIMIT` | 2 400 | Jour UTC en cours et 30 jours précédents |

Une valeur nulle ou invalide suspend les alertes. Les messages d’authentification restent prioritaires et ne sont jamais bloqués par ces seuils. En cas de dépassement, les alertes restantes sont réévaluées une seule fois à 00 h 01 UTC le lendemain et abandonnées après 24 h. Les notifications dans Trame restent disponibles.

Les compteurs sont propres au déploiement et démarrent à la mise en service. Ils ignorent les envois antérieurs, les autres applications et les e-mails entrants du compte Resend. Ajuster les seuils en gardant une marge pour ces usages et pour l’authentification, selon les [quotas du compte](https://resend.com/docs/knowledge-base/account-quotas-and-limits).

## Modération et fermeture du compte

Pour donner accès à l’ensemble des signalements, définir sur **Convex** la variable facultative `MODERATOR_USER_IDS` avec les identifiants Better Auth séparés par des virgules. Sans cette variable, seuls les créateurs concernés reçoivent les signalements.

Le proxy d’authentification doit transmettre l’en-tête `X-Trame-Closure` à Better Auth. Le serveur rattache le choix à l’identifiant de session et lance les retraits par lots après la suppression effective du compte. Déployer le schéma, les index et les fonctions Convex avant de mettre cette interface en ligne.

## Limitation des requêtes

Les seuils du composant [Rate Limiter de Convex](https://www.convex.dev/components/rate-limiter) se règlent dans [`rateLimits.ts`](../../packages/backend/convex/rateLimits.ts). Chaque opération dispose d’une réserve qui se recharge en continu. Par exemple, `perMinute(6, 3)` autorise trois commentaires de suite, puis rend un envoi possible toutes les dix secondes.

- Les quotas s’appliquent par compte, tous projets confondus. Les mentions « J’aime », les abonnements et les modifications de la bibliothèque partagent un quota. L’envoi, la validation et la reprise d’une demande IA en partagent un autre. Les illustrations d’une génération en cours ne consomment pas de demande supplémentaire.
- La connexion par e-mail, l’inscription, la vérification et la réinitialisation ont chacune un quota par adresse. Le compteur utilise une signature de l’adresse normalisée avec `BETTER_AUTH_SECRET`, même si aucun compte ne correspond.
- Les fichiers ont des quotas séparés par opération. Les envois sont décomptés avant lecture du contenu, y compris si le fichier se révèle illisible. La génération d’URL d’envoi R2 et la synchronisation des métadonnées exigent une session.
- Le compteur de vues a un plafond par chapitre, après déduplication sur 24 heures. Les vues excédentaires sont ignorées et la lecture reste accessible.

En cas de dépassement, les mutations renvoient une erreur `RateLimited` avec `retryAfter` en millisecondes. Les routes HTTP concernées renvoient le statut `429` et l’en-tête `Retry-After` en secondes. Les tests s’exécutent avec `bun test packages/backend` sans déploiement distant.

## Fichiers, IA et abonnements

- [Stockage Cloudflare R2 et traitement des images](stockage.md)
- [Fournisseurs IA et clés personnelles](agent.md)
- [Abonnements et recharges avec Polar](abonnements.md)

## Référencement en production

Définir `VITE_SITE_URL` avant `bun run build` avec l’origine publique de Trame, par exemple `https://bd.example.org`. Utiliser le même domaine que pour `SITE_URL` sur Convex. Cette valeur fixe les URL canoniques, les aperçus de partage et le domaine du sitemap, même derrière un proxy. Si elle est absente, Trame reprend l’origine de la requête.

Déployer la requête Convex `comicPublications:sitemap` avec le frontend. Le serveur TanStack Start génère `/robots.txt` et `/sitemap.xml` à la demande. Les rediriger vers ce serveur si un CDN sert les fichiers statiques. Le sitemap inclut les pages publiques et les identifiants des chapitres publics, de leurs séries et de leurs créateurs. Les caches peuvent retarder une mise à jour de quelques minutes.

Le HTML initial contient les informations de partage, les données structurées et les premiers liens du catalogue. Les écrans de compte, les brouillons, les projets et les profils sans chapitre public restent en `noindex`. Après déploiement, vérifier les URL dans `/sitemap.xml` puis le soumettre à Google Search Console.
