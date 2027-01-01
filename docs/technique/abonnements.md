# Abonnements Trame avec Polar

[← Documentation de Trame](../../README.md#documentation)

L’intégration est facultative. Le [composant Convex Polar](https://www.convex.dev/components/polar) gère les clients, les produits, le paiement hébergé, le portail et la synchronisation des abonnements. Seules les fonctions de l’atelier utilisent la clé OpenRouter de Trame. Les [comptes personnels](agent.md) restent disponibles sans abonnement.

## Configurer les offres Pro et Studio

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

## Vérifier le paiement en mode test

Lancer `bun run dev` à la racine. Pour importer les produits créés avant l’activation du webhook, exécuter `bunx --bun convex run billing/polar:syncProducts` depuis `packages/backend`.

Avec une adresse vérifiée, ouvrir **Paramètres → Abonnement**. Vérifier les prix, payer en mode test, puis contrôler l’activation après réception du webhook signé. Tester un changement d’offre et une résiliation depuis le portail. **Les générations OpenRouter restent payantes en mode test Polar.**

## Calcul du quota mensuel

Le quota mensuel Trame est commun à l’assistant et aux images, tous projets confondus. Polar fixe le début et la fin de chaque période de facturation (`currentPeriodStart` et `currentPeriodEnd`). Le quota revient à 100 % sans cumul quand Polar confirme une nouvelle période active. Si la confirmation tarde, les appels Trame sont suspendus dès l’échéance. Le retour du paiement ne donne aucun droit à lui seul.

Un changement d’offre sur le même abonnement en cours de période conserve les dépenses et les réservations. Une résiliation en fin de période laisse l’accès ouvert jusqu’à l’échéance. Le coût d’un appel terminé après le renouvellement reste rattaché à sa période d’origine.

Avec `TRAME_MONTHLY_USD=5` et `TRAME_MONTHLY_STUDIO_USD=18`, l’interface affiche un quota Studio de 3,6 fois celui de Pro. Ce rapport suit les budgets configurés. Les montants en dollars restent côté serveur.

### Remplacer les anciens budgets hebdomadaires

Renseigner les deux variables mensuelles sur Convex avant de déployer pour fixer les nouveaux budgets. En leur absence, Convex accorde en une seule fois quatre fois les anciens budgets hebdomadaires (`TRAME_WEEKLY_USD` et `TRAME_WEEKLY_STUDIO_USD`, ou les anciens budgets séparés `TRAME_WEEKLY_CHAT_USD` et `TRAME_WEEKLY_IMAGES_USD` pour Pro). Dès que `TRAME_MONTHLY_USD` est définie, les variables hebdomadaires sont ignorées pour les deux offres.

L’ancien compteur ne conservait que la dernière semaine utilisée. Si elle a commencé dans la période de facturation en cours, ses dépenses et réservations sont reprises automatiquement. Les semaines déjà écrasées ne peuvent pas être reconstituées. Aucune migration manuelle des compteurs n’est nécessaire.

## Suivre la consommation dans l’atelier

Dans l’atelier, les indicateurs en bas du panneau **Pages et calques** suivent les modèles choisis indépendamment pour l’assistant et les illustrations dans la conversation active.

- Avec **Trame**, l’anneau indique le quota mensuel restant. Un second anneau indique le solde des recharges éventuelles. Le survol du compte révèle les pourcentages et la date de réinitialisation. Le panneau signale les seuils de 25 %, 10 % et 5 % restants.
- Avec **OpenRouter**, le [solde du compte personnel](https://openrouter.ai/docs/api/api-reference/credits/get-remaining-credits) s’affiche en dollars si la clé autorise sa lecture. Il s’actualise après chaque réponse de l’agent et chaque image générée via ce compte, y compris au cours d’une série.
- Si l’un des modèles passe par Trame et l’autre par OpenRouter, l’anneau entoure l’avatar et le solde apparaît à droite. Le survol précise quel fournisseur sert à chaque usage.
- Avec uniquement des clés personnelles **Gemini** ou **OpenAI**, le logo du fournisseur remplace le chevron. Si les deux fournisseurs sont utilisés, leurs logos apparaissent côte à côte, celui de l’assistant en premier. Les [logos de Lobe Icons](https://github.com/lobehub/lobe-icons/tree/master/packages/static-svg) sont hébergés avec l’application.

Le menu du compte donne accès aux deux indicateurs dès que les comptes correspondants sont connectés. **Détail de la consommation** indique la part du quota Trame utilisée par l’assistant et les images. Le menu permet aussi d’actualiser le solde OpenRouter manuellement, de consulter les éventuels crédits offerts sous conditions et d’accéder à la facturation de Google Gemini et d’OpenAI. Le plafond de la clé OpenRouter peut limiter les dépenses.

## Modèles et changements d’offre

| Accès | Scénario et dialogues | Illustration et retouche |
| --- | --- | --- |
| Pro et Studio | Gemini 3.8 Flash, Claude Haiku 5.5 | Seedream 5.0 Flash, Nano Banana 2.1 |
| En plus dans Studio | Claude Sonnet 5.5, Gemini 4 Hydrogen | Nano Banana 3, GPT Image 2.6 Sunburst |

Le [catalogue](../../packages/backend/agent/catalog.ts) distingue les identifiants de l’abonnement des modèles payés par le compte OpenRouter personnel. Ce dernier donne accès à tous les modèles intégrés, même sans abonnement. Les conversations Trame conservent leurs identifiants enregistrés. Les choix par défaut correspondent désormais à Gemini 3.8 Flash et Seedream 5.0 Flash, et le choix économique de conversation à Claude Haiku 5.5.

Pour tester un changement d’offre, passer de Pro à Studio dans le portail Polar et attendre la synchronisation. Vérifier que les modèles Studio se déverrouillent dans les réglages, la validation et la reprise. Après un retour à Pro, l’utilisateur peut remplacer les sélections verrouillées et conserve ses autres choix. Convex vérifie les droits avant chaque appel facturé à Trame.

Convex réserve une estimation avant chaque appel, y compris les échanges intermédiaires de l’agent. Le coût renvoyé par OpenRouter ajuste cette réservation. Si le coût reste inconnu, l’estimation est conservée. Le dernier appel peut coûter davantage que prévu, sans supplément pour l’abonné. Calibrer le budget et les [estimations par modèle](../../packages/backend/convex/billing/quota.ts) avant ouverture. Aucun basculement automatique sur un compte personnel n’a lieu.

## Recharges ponctuelles pour Pro et Studio

1. Dans l’organisation Polar de test, ouvrir **Catalog → New Product** et créer trois [produits](https://polar.sh/docs/features/products) en **One-time purchase** avec chacun un seul prix fixe actif et positif (**Fixed price**). Définir les prix de vente dans Polar. Éviter les remises de 100 %, les commandes à montant nul sont ignorées.
2. Vérifier les événements du webhook ci-dessus, déployer le backend et le frontend, puis renseigner les identifiants **des produits** sur le déploiement Convex correspondant. Chaque produit doit être distinct des autres recharges et des deux abonnements. Une recharge sans identifiant ou sans tarif valide reste masquée. Si nécessaire, synchroniser le catalogue depuis `packages/backend` avec `bunx --bun convex run billing/polar:syncProducts`.

| Produit suggéré | Variable Convex | Budget interne | Part de Pro (5 $) | Part de Studio (18 $) |
| --- | --- | ---: | ---: | ---: |
| Trame · Recharge S | `POLAR_TOPUP_SMALL_PRODUCT_ID` | 2,50 $ | 50 % | 13,9 % |
| Trame · Recharge M | `POLAR_TOPUP_MEDIUM_PRODUCT_ID` | 5 $ | 100 % | 27,8 % |
| Trame · Recharge L | `POLAR_TOPUP_LARGE_PRODUCT_ID` | 10 $ | 200 % | 55,6 % |

Les [capacités internes](../../packages/backend/convex/billing/config.ts) sont identiques pour les deux offres. Le montant payé est celui de Polar. Lancer l’achat depuis **Paramètres → Abonnement → Recharges ponctuelles** avec un compte abonné et vérifié. Seules les commandes associées à une session de paiement créée par Trame sont créditées. Éviter les liens de paiement publics et les ventes directes hors de l’application.

Pour tester, effectuer un achat en sandbox, vérifier l’historique et l’anneau extérieur turquoise dans l’atelier, puis rejouer `order.paid` et vérifier que le solde reste identique. Un [remboursement](https://polar.sh/docs/features/refunds) partiel réduit la capacité initiale au prorata du montant hors taxes remboursé. Un remboursement intégral retire le solde de la recharge. Vérifier `order.refunded` avant d’activer les produits de production.

Chaque achat reste valable 90 jours, y compris après un renouvellement ou un changement d’offre. Un abonnement actif est nécessaire pour l’utiliser. L’expiration continue pendant une interruption. Le solde qui expire le plus tôt est consommé en premier, avec priorité au quota mensuel à date égale. L’anneau intérieur affiche le quota mensuel, l’anneau extérieur la part restante des recharges encore valides. Une recharge ne change ni les modèles inclus ni la date de renouvellement.

## Passage en production

Avant la mise en production, faire valider l’activité par Polar selon sa [politique d’utilisation](https://polar.sh/legal/acceptable-use-policy), vérifier les [conditions OpenRouter](https://openrouter.ai/terms) et celles des modèles, puis utiliser les identifiants, produits et webhook propres à la production.
