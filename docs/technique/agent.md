# Configurer les fournisseurs IA

[← Documentation de Trame](../../README.md#documentation)

Convex utilise TanStack AI pour les conversations avec Google Gemini, OpenAI et OpenRouter. La [connexion OAuth PKCE d’OpenRouter](https://openrouter.ai/docs/guides/overview/auth/oauth) revient sur `/api/openrouter`. Pour OpenRouter, configurer `SITE_URL` sur Convex avec l’origine exacte de l’application, en HTTPS en production.

Les comptes personnels fonctionnent sans abonnement. Pour proposer les offres Pro et Studio, consultez la [configuration de Polar](abonnements.md).

## Protéger les clés des comptes personnels

Avant la première connexion, il est recommandé de définir un secret dédié sur le déploiement Convex. Exécutez cette commande une seule fois depuis `packages/backend`.

```bash
bunx --bun convex env set AGENT_ENCRYPTION_KEY "$(openssl rand -base64 32)"
```

Le serveur chiffre les clés avec AES-256-GCM et une clé dérivée par compte et fournisseur. À défaut de secret dédié, il utilise `BETTER_AUTH_SECRET`. Conserver le secret utilisé (32 caractères minimum) côté serveur. Un changement impose de reconnecter les fournisseurs.

Connectez-vous ensuite à Trame pour [associer un fournisseur et choisir les modèles](../agent/conversation.md#choisir-un-fournisseur).

## Images de l’agent

Déployer le [Worker de fichiers](stockage.md) avec les liaisons `FILES` et `IMAGES` avant les fonctions Convex. Le Worker utilise [Cloudflare Images](https://developers.cloudflare.com/images/optimization/binding/) pour les zooms de page et les aperçus redimensionnés des annotations et du mode Directeur. Ces opérations consomment des transformations Images. Les références en taille d’origine passent directement par R2.

Pour tous les fournisseurs, Convex vérifie le propriétaire et le brouillon, puis signe les accès privés aux références pour cinq minutes. Les fournisseurs chargent les images directement via ces liens. Le cache CDN public les exclut.

### Connexion directe à Gemini ou OpenAI

- Avec une connexion directe, Convex transmet au Worker privé de Trame les consignes, les liens et la clé personnelle du fournisseur dans le corps d’un POST signé en HTTPS. Le Worker utilise cette clé en mémoire pour un appel à [Gemini Interactions](https://aistudio.google.com/docs/image-generation) ou à [OpenAI Images](https://developers.openai.com/api/docs/guides/image-generation). Il ne suit aucune redirection et n’enregistre ni la clé ni le contenu des diagnostics du fournisseur. Ne pas journaliser les corps des requêtes.
- Le Worker réserve la destination R2 avant l’appel pour bloquer les envois en double. Il décode le résultat, contrôle son format et sa taille (12 Mo maximum) et remplace la réservation par l’image privée. Convex reçoit uniquement la taille, le format et l’empreinte SHA-256. En cas d’échec, Convex programme le nettoyage de la réservation après l’expiration de la commande.

### OpenRouter

- Pour chaque illustration approuvée, Convex soumet une seule [tâche OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation#asynchronous-image-jobs) et consulte son état. Le compte doit autoriser les URL temporaires. La rétention zéro (ZDR) est incompatible avec ces tâches. Aucune nouvelle commande ni transmission en Base64 ne suit un refus.
- OpenRouter conserve une copie temporaire de l’image et fournit une [URL signée valable 24 heures](https://openrouter.ai/docs/guides/features/zdr#signed-urls-for-generated-media). Traiter ce lien comme un secret. Convex le transmet dans le corps d’un POST signé au Worker, qui importe directement le fichier dans R2 après contrôle du format et de la taille (12 Mo maximum). Les clés OpenRouter restent dans Convex. Seuls l’identifiant R2 et les métadonnées sont conservés pour accéder à l’image.
- Si le suivi ou l’import échoue, vérifier la facturation avant de reprendre. Une génération terminée peut être payante même si le fichier n’a pas pu être enregistré.

## Exécution des demandes

La préparation n’a pas de durée maximale. Chaque appel au modèle dispose de 220 secondes dans une tâche Convex distincte. Si une tâche reste sans réponse pendant cinq minutes, seule cette étape est interrompue. L’agent choisit le nombre de lectures et de simulations utiles à la demande. Avec un abonnement Trame, le serveur vérifie le quota avant chaque appel au modèle.

Si un tour répète uniquement des consultations déjà effectuées, ou si trois tours consécutifs ne fournissent aucun résultat ni diagnostic nouveau, le serveur ferme les outils et demande à l’agent de conclure avec les résultats disponibles. Si une étape de composition ne fait que répéter des commandes déjà vérifiées ou demande une suite sans avancer, la préparation s’arrête.

Pour Gemini via OpenRouter, le format JSON du plan est décrit dans les instructions et vérifié par Convex. Google Vertex refuse la combinaison de `response_format` et des outils sur cette route.

## Tests

Les tests de l’agent se lancent avec `bun test` à la racine. Ils simulent les appels aux services externes.
