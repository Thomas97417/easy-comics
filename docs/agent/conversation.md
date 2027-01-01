# Démarrer une conversation avec l’agent IA

[← Documentation de Trame](../../README.md#documentation)

L’agent peut relire un scénario, proposer des dialogues ou composer des planches. Vous choisissez séparément les modèles de conversation et d’illustration. Vous pouvez utiliser vos propres comptes API ou [un abonnement Trame](../technique/abonnements.md).

## Choisir un fournisseur

Si vous hébergez Trame, vérifiez la [configuration de l’agent](../technique/agent.md) avant de connecter votre premier compte.

Connectez-vous à Trame. Dans l’atelier, choisissez **+ → Agent IA**. Associez OpenRouter ou choisissez **Google Gemini** ou **OpenAI**. Une fois la conversation ouverte, les clés se gèrent dans **Modèles et réglages → Gérer les connexions IA** ou **Paramètres → Sécurité**. Les modèles de conversation et d’illustration se choisissent dans **Modèles et réglages**.

[Clés Gemini dans Google AI Studio](https://aistudio.google.com/apikey) · [Clés OpenAI](https://platform.openai.com/api-keys)

## Préparer une demande

Décrivez votre demande ou utilisez [Annoter avec l’IA](illustrations.md#annoter-avec-lia). L’agent adapte son travail à chaque consigne et peut combiner récit, dessin et lettrage dans une même proposition. Les exemples de la nouvelle conversation et du menu **Exemples de demande** suivent la sélection et les annotations en attente. Un clic ajoute au brouillon une demande complète qui nomme les calques concernés. Pour un dessin, le clic joint aussi son image, même si la mémoire narrative est désactivée. Vous pouvez modifier la demande ou retirer l’image avant l’envoi.

> Dans la deuxième case, raccourcis la réplique pour qu’elle tienne sur deux lignes. Garde le ton du personnage.

### Ce que reçoit le modèle

À l’envoi, le modèle reçoit les échanges récents, la liste des pages, un résumé des calques de la page active et les détails des calques modifiables annotés. Selon les réglages du fil, il reçoit aussi des extraits de la trame, la [mémoire narrative](recit.md#références-et-mémoire-narrative), le texte intégral de **Histoire et univers** et jusqu’à huit fiches de personnages et de styles. Il peut recevoir quatre pièces jointes et jusqu’à quatre images en taille réduite liées aux suggestions et aux annotations.

Les outils consultent cet instantané et peuvent agrandir les aperçus transmis. L’estimation de la place du texte et la détection des chevauchements hors rotation sont indicatives. Les illustrations utilisent les fiches de personnages et de styles actives, les pièces jointes et l’image source de chaque retouche.

## Suivre la génération

L’agent choisit sa méthode à partir de la demande et du projet. Il peut répondre directement, consulter les outils de l’atelier ou préparer la proposition en plusieurs étapes. Le **Plan de travail** suit les opérations réellement engagées et les commandes vérifiées. Déplier le résumé pour consulter les pages, cases ou calques concernés, les résultats des contrôles, leur durée et les compteurs d’appels et de jetons. Une **correction validée** reste visible et sort du compteur **à revoir**.

La réponse et le **Choix créatif** apparaissent séparément, au fil des fragments reçus. Pendant la rédaction, le chat affiche aussi des **brouillons** repliables pour la série, le chapitre et les fiches. Certains fournisseurs envoient le texte d’un outil en un seul bloc. Pour les lots longs, l’aperçu privilégie les derniers éléments rédigés.

Les brouillons sont en lecture seule. À la fin, les propositions vérifiées les remplacent et vous pouvez relire chaque lot complet avant de choisir **Appliquer** ou **Écarter**. En cas d’interruption, les textes provisoires disparaissent.

Pendant la préparation, le journal affiche le temps écoulé, les pages fournies en contexte et les fiches jointes. L’agent peut expliquer un choix de cadrage, de rythme ou de lettrage au début de chaque étape créative. Déplier un outil pour lire son nom technique. Son résultat, la cible et la durée restent visibles dans le journal. **Détails techniques** regroupe le modèle, les appels, les jetons et le coût disponible.

La page active, la fin du récit et les aperçus joints décrivent le contexte de la demande. Les lignes de consultation apparaissent lorsqu’un outil est effectivement appelé. L’agent choisit les lectures utiles selon le sens de la demande. Il peut relire le chapitre (`readChapter`), examiner une page (`readPage`), agrandir un aperçu joint (`getPagePreview`), consulter une section du scénario partagé (`readStoryPlan`) ou retrouver les mentions d’un personnage (`readCharacters`). Plusieurs consultations peuvent être regroupées. Chaque tour d’outils entraîne un nouvel appel au modèle pour exploiter les résultats.

La mention **Suite après la page 6** indique le point de départ retenu après une lecture réussie. Elle reste visible quand le journal est replié. Cliquer sur la cible d’une consultation pour retrouver la planche ou la fiche quand elle est disponible. La reprise d’une étape sauvegardée conserve le point de départ et les références de la demande initiale.

Le **Brouillon de l’étape** compte les éléments repérés dans la réponse en cours, notamment les pages, les cases, les scènes, les bulles et les effets. Ces chiffres provisoires dépendent des fragments envoyés par le fournisseur. Les compteurs repartent à zéro à chaque appel. Seules les étapes vérifiées et sauvegardées permettent une reprise. Un **Brouillon non validé** reste consultable sous forme de compteurs dans la tentative interrompue.

Une fois le découpage approuvé, le chat indique la planche et la case de l’illustration en cours, avec son résumé lorsqu’il est disponible. Les miniatures situent les dessins terminés et celui en cours sur les planches dont le découpage est connu. Les choix créatifs des étapes validées se retrouvent en dépliant le résumé de l’activité.

## Vérifier le découpage et le coût

Vérifier le [découpage](illustrations.md#examiner-les-changements), le fournisseur et le nombre d’images avant de confirmer, y compris en mode **Automatique**. Chaque demande peut concerner quatre planches et seize illustrations au maximum. Avec Trame, l’estimation indique la part du quota mensuel commun utilisée par les images sélectionnées. Avec un compte personnel, le fournisseur facture le chat et les images séparément. Le détail affiche une estimation quand le tarif par image est connu.

## Interrompre ou reprendre une demande

Pour une suite de deux planches, l’agent peut par exemple préparer une page à la fois, puis placer le lettrage et les effets sur les cadres calculés. Convex vérifie et sauvegarde les commandes cumulées avant de lancer l’étape suivante. Seule la proposition complète est soumise à l’auteur. L’agent peut corriger une fois une étape invalide.

**Arrêter après cet appel** laisse l’appel en cours se terminer et empêche le suivant. Après une pause ou une erreur, **Reprendre la préparation** poursuit la demande à partir de la dernière étape validée, même avec un autre modèle. Par exemple, si le lettrage échoue après deux pages validées, l’agent reprend le lettrage. Avant la première sauvegarde, **Réessayer** relance la préparation avec la demande et ses références d’origine. **Écarter la proposition** supprime le point de reprise. Les erreurs de réseau et de facturation ne déclenchent aucune relance automatique.

Convex poursuit la génération après fermeture de l’onglet. **Reprendre** conserve les illustrations terminées. Dans le détail de la préparation ou d’une illustration, déplier **tentative précédente** pour retrouver son modèle, ses étapes, l’erreur et le coût communiqué. Le total sous le découpage inclut les essais facturés sur les comptes personnels, même en cas d’échec. Un prix non communiqué rend ce total partiel. Les anciens échanges conservent le niveau de détail disponible à l’époque. Après une interruption réseau, vérifier la facturation avant de relancer un appel sans réponse.

## Retrouver la conversation

Les conversations privées suivent le brouillon lors du premier enregistrement. À la réouverture de l’atelier, **Agent IA** retrouve la dernière conversation sélectionnée pour cette BD et ce compte. Un lien de notification ouvre directement la conversation concernée. Après réouverture ou modification du projet, examiner la proposition sur le canevas. L’application crée une seule entrée dans l’historique. Enregistrer une première fois pour activer la synchronisation des calques et des images sur le compte (100 pages et 80 Mio maximum).

## Dictée vocale

Dans **Atelier → Agent IA**, cliquer sur le micro à côté de la flèche d’envoi et autoriser l’accès au microphone. Le bouton ✓ termine la dictée. Le texte s’ajoute au brouillon et reste modifiable avant l’envoi. Le bouton × ou la touche Échap annule la dictée. Le micro nécessite HTTPS ou localhost.

- Dans **Modèles et réglages → Dictée vocale**, choisir **Automatique**, **Web Speech API** ou le modèle d’un fournisseur connecté. Le choix est propre à la conversation et indépendant du modèle d’illustration.
- Avec un modèle de conversation Trame, **Automatique** utilise la dictée du navigateur. Pour utiliser un compte personnel avec ce modèle, sélectionnez-le explicitement pour la dictée.
- Avec un modèle personnel, **Automatique** suit le fournisseur du chat. S’il est déconnecté, Trame choisit le premier compte disponible dans l’ordre OpenRouter, Google Gemini, OpenAI. Si un fournisseur choisi manuellement se déconnecte, Trame ne bascule pas sur un autre compte IA.
- Pour la dictée via un fournisseur IA, à la validation ou après deux minutes, l’action Convex `agent/dictation:transcribe` transmet l’extrait au fournisseur indiqué. OpenRouter utilise Whisper Large V3 Turbo, Google Gemini utilise Gemini Transcribe 1 et OpenAI utilise GPT-Transcribe. La limite est de 3 Mio par extrait. La transcription peut être facturée même si le message n’est jamais envoyé. Une fois la requête partie, annuler ignore le résultat.
- **Web Speech API** permet de préparer une demande en français sur les navigateurs compatibles, même avec un compte IA connecté. Trame l’utilise aussi quand aucun fournisseur n’est connecté. Le navigateur peut utiliser un service distant. Il faut connecter un fournisseur pour envoyer le texte à l’agent.
- Trame ne joint pas l’audio à la conversation et ne l’enregistre ni dans le stockage de fichiers Convex ni dans R2. La transcription a son propre quota par compte. Une erreur ne déclenche aucun nouvel appel automatique.
