# Écrire dans Trame depuis la conversation

[← Documentation de Trame](../../README.md#documentation)

Dans **Agent IA**, choisissez **Construire la trame** ou **Créer les personnages**, ou écrivez directement votre demande. Par exemple, « Relis l’intrigue de la série. Dans le chapitre, crée un indice et une révélation, relie-les par Prépare et mets à jour la fiche de Susanne. »

Pour démarrer, [choisissez un modèle dans l’atelier](conversation.md#choisir-un-fournisseur). Pour travailler directement sur les cartes, consultez le guide [Scénario et dialogues](../guides/scenario.md).

## Lire et modifier la trame

Avec **Références → Trame** activé, l’agent peut parcourir les fils, les cartes et leurs liens dans la série et le chapitre ouvert (`readStoryGraph`), puis lire des cartes ou le scénario en entier (`readStoryNodes`). La conversation utilise la version de travail au moment de l’envoi. Le modèle reçoit les extraits choisis et les résultats des consultations qu’il demande. Désactivez **Trame** pour retirer les deux cartes du récit et les extraits. **Histoire et univers**, les personnages et les styles ont leurs propres interrupteurs. Seules les fiches actives sont consultables avec `readReferences`.

Le journal indique les lectures, les outils utilisés et les choix narratifs partagés par l’agent. Cliquez sur une lecture pour retrouver la trame ou la carte, ou sur une fiche pour consulter la version envoyée. Trois outils préparent des changements soumis à votre accord.

- `proposeStoryChanges` crée ou modifie les fils, les cartes et les relations entre cartes. Il peut aussi retravailler le résumé de l’intrigue ou le scénario, prévoir un événement pour un chapitre et rattacher une carte à une page ou à une idée de série existante.
- `proposeReferences` prépare les textes des personnages, des styles et de **Histoire et univers**. Les images des fiches existantes sont conservées.
- `proposeSeries` prépare le rattachement à une série existante ou la création d’une série du même format. L’atelier détermine les brouillons à rattacher à partir des liens entre les chapitres. Le modèle reçoit leurs numéros et ne choisit aucun identifiant de projet.

## Retrouver et rattacher une série

Depuis un brouillon indépendant, choisissez **Retrouver ma série** dans les suggestions de la conversation. Avec le partage de Trame activé, l’outil `searchSeries` consulte les titres, résumés et courts extraits d’intrigue des séries de votre compte au même format (BD ou webtoon). Le journal indique les séries consultées. Si plusieurs résultats correspondent, précisez lequel utiliser. **Regrouper en série** permet aussi de proposer une création si aucune série ne convient. Une série du même titre, même avec des différences d’accents, de casse ou de ponctuation, est proposée en priorité.

Relisez le titre et les brouillons concernés. Les numéros de travail déjà occupés sont réservés et la proposition indique les éventuels décalages. Les titres des fichiers restent intacts. En cas de fiches de personnage ou de style homonymes, corrigez leurs noms puis demandez une nouvelle proposition. Traitez les autres propositions de la réponse, puis confirmez le rattachement ou choisissez **Écarter**. Même en mode automatique, **Tout accepter** laisse cette décision séparée.

La série existante garde son intrigue. Une série créée avec **Créer et rattacher** reprend la trame de l’onglet **Série** du chapitre ouvert. Les fiches sont partagées entre les chapitres. Les planches locales restent sur l’appareil, les projets enregistrés sur le compte y restent, et rien n’est publié. Si la connexion ou l’écriture locale s’interrompt après validation, **Terminer le rattachement local** reprend l’opération depuis la conversation sans créer une deuxième série.

## Travailler sur un autre chapitre

Pour travailler dans un autre chapitre, écrivez par exemple « Prépare la trame du chapitre 2 » ou « Ouvre le chapitre 3 ». L’agent indique le numéro visé dans `proposeStoryChanges` avec `targetChapter`. L’atelier recherche le chapitre ou le brouillon correspondant dans la même série. Lorsque plusieurs brouillons correspondent, choisissez celui à ouvrir. **Ouvrir**, **Ouvrir et appliquer** et **Créer et ouvrir** précisent l’action avant votre accord. Une simple demande d’ouverture ne crée aucun brouillon manquant.

Un nouveau chapitre est un brouillon privé sur cet appareil, au format du projet. Pour un projet indépendant sans numéro, l’atelier prend le projet ouvert comme premier chapitre et copie la trame de série dans le nouveau brouillon. Il conserve localement le lien entre ces chapitres. La conversation reste dans le projet de départ. Le modèle reçoit les numéros connus et la trame partagée du projet actif. Pour un autre chapitre, il peut proposer des ajouts au scénario et de nouvelles cartes reliées, sans remplacer le contenu déjà présent ni modifier les planches du projet de départ.

## Examiner les propositions

Si l’agent propose plusieurs cartes sans préciser de liens, Trame les relie par **Puis** dans l’ordre proposé, séparément pour chaque fil. Les liens apparaissent dans la proposition avant validation. Les relations explicites et les cartes demandées comme indépendantes sont conservées. Pour une ancienne proposition déjà acceptée dont les cartes sont encore isolées, **Relier les cartes** ajoute ces liens sans recréer les cartes.

L’agent peut corriger ses propositions de série, de chapitre et de fiches tant qu’il progresse. Chaque nouvelle proposition valide remplace le lot du même périmètre. Le journal précise les motifs de refus connus, par exemple un lien vers une carte inconnue. Une correction validée reste visible dans la même tentative.

Si le modèle termine avec une réponse JSON illisible ou incomplète, l’agent peut la corriger une fois, même après de simples lectures. **Correction par l’agent** indique la reprise dans le journal. Les résultats des outils sont réutilisés et les lots vérifiés sont préservés. Le quota et la pause restent contrôlés avant chaque appel supplémentaire. Les erreurs réseau, un refus du fournisseur ou une limite de longueur signalée ne déclenchent pas cette reprise. Si les propositions de Trame sont déjà vérifiées, une conclusion en texte simple peut les accompagner sans appel supplémentaire. Une réponse illisible ne fournit jamais de commande de planche.

Vérifiez **Version à l’envoi** et le résultat proposé. **Appliquer** et **Écarter** agissent séparément sur la série, le chapitre et les fiches, même en mode **Automatique**. Dès que plusieurs blocs restent à valider pour la dernière réponse, **Tout accepter** apparaît au-dessus de la zone de saisie. Dans une réponse plus ancienne, le bouton reste avec les propositions. Il respecte les choix déjà faits et les planches conservent leurs propres commandes.

Les modifications de trame rejoignent l’historique de l’éditeur correspondant. Les fiches sont enregistrées ensemble dans la bibliothèque du projet ou de la série. Si une trame ou une fiche concernée a changé, demandez une proposition mise à jour. Le journal conserve votre décision après réouverture.

## Références et mémoire narrative

Dans **Agent IA**, le bouton **Références** au-dessus du message résume ce qui accompagnera la demande en cours. Il indique l’accès à la trame, le nombre de pages de mémoire et les fiches retenues. **Cet envoi uniquement** regroupe le récapitulatif, les annotations et les pièces jointes du message. Le compteur exclut le contexte toujours inclus, affiché sous la sélection.

L’aperçu est replié par défaut. Le chevron à droite de **Gérer** ou **Ajouter** permet de le déplier ou de le replier. Le navigateur mémorise le dernier choix, même après un rechargement. Le compteur reste visible et les détails sont accessibles au survol dans les deux cas. Replier l’aperçu laisse la sélection intacte.

Cliquer sur **Gérer** ou **Ajouter** pour ouvrir **Trame → Références IA**. Le même compteur figure dans **Références jointes**. Les échanges récents, la liste des pages et les informations sur les calques de la page active figurent à part dans **Toujours inclus**.

Dans **Autres références**, activer une source disponible pour la faire passer dans la sélection. Une option activée sans contenu reste dans **Indisponibles pour ce message**. Les raccourcis **À créer dans Série** ouvrent la rubrique où préparer les repères manquants. Cliquer sur le nom de la conversation ou sur **Retour à la conversation** pour reprendre le brouillon avec ses pièces jointes.

L’option **Trame** donne accès aux cartes et joint les passages du scénario et des dialogues utiles à la demande. **Voir les extraits joints** permet de les lire avant l’envoi. La **Mémoire narrative** couvre le chapitre ouvert, y compris les planches qui suivent la page active. Une option activée peut ne rien joindre, par exemple si les planches sont vides. Les **fiches** actives accompagnent chaque demande du fil. Le **Récapitulatif de la série**, quand il est disponible, se choisit pour un seul message.

### Décrire l’univers de la série

Dans **Trame → Série**, le volet de gauche regroupe **Univers**, **Personnages** et **Styles**. Les repères privés sont communs à tous les chapitres de la série. Ils restent propres au projet avant son rattachement à une série. Un nouveau chapitre y accède dès son ouverture, avant sa première sauvegarde.

Dans **Univers**, écrire les repères durables dans **Histoire et univers** (6 000 caractères), puis choisir **Enregistrer le texte**. Les modifications en cours restent disponibles pendant la navigation dans l’atelier et ne sont pas jointes avant leur enregistrement. Quand **Histoire et univers** est activé dans **Références IA**, l’agent reçoit le texte enregistré en entier à chaque message de cette conversation, même si le partage de la trame est désactivé. **Voir le texte joint** permet de le relire et **Modifier dans Série** ramène au champ d’écriture.

**Mes créations → Mes séries → Modifier la série** donne accès au même texte privé. Les textes distincts des anciennes fiches sont regroupés sans troncature. Un texte fusionné qui dépasse déjà 6 000 caractères peut être relu et raccourci. L’agent s’en sert pour préparer le récit et préserve les révélations à venir. Le texte n’est pas ajouté automatiquement aux consignes d’illustration. Si la série hérite de plus de huit fiches de personnages et de styles, sélectionner au maximum huit de ces fiches par conversation avant l’envoi.

### Choisir les personnages et les styles

Dans **Série → Personnages** ou **Série → Styles**, choisir **Ajouter un personnage** ou **Ajouter un style**. Donner un nom à la fiche, puis ajouter une description ou une image si nécessaire. Pour reprendre un dessin de la planche, le sélectionner dans l’atelier et choisir **Utiliser la sélection**. Cliquer sur une fiche pour la modifier. La corbeille permet de la supprimer après confirmation. Les deux catégories partagent une limite de huit fiches.

Dans **Références IA**, ouvrir une fiche pour lire sa description et agrandir son image. La consultation laisse la sélection intacte. Utiliser l’interrupteur de la fiche pour la joindre à la conversation ou la retirer. Les raccourcis **Personnages** et **Styles** mènent à la rubrique correspondante dans **Série**. Depuis cette rubrique, **Voir les références IA** ramène aux choix du fil.

Dans une nouvelle conversation, **Histoire et univers** et les fiches sont activés par défaut. Leurs interrupteurs sont indépendants du partage de la trame et de la mémoire narrative. Les choix du brouillon sont enregistrés avec le premier message. Ensuite, chaque changement est enregistré immédiatement pour ce fil. Une demande déjà envoyée garde ses références d’origine pour le chat et les illustrations.

La création, la modification et la suppression d’une fiche s’appliquent à tous les chapitres de la série. Chaque nouvelle fiche est active par défaut dans tous les fils. La mémoire narrative conserve uniquement le récit du chapitre ouvert. Son interrupteur et ceux des fiches restent propres à la conversation.

### Poursuivre le récit et corriger les résumés

Pour créer une suite, décrire la scène dans **Agent IA** depuis n’importe quelle page du chapitre. Avec la mémoire activée, l’agent est invité à poursuivre la dernière scène du récit. On peut aussi choisir un autre départ, par exemple « Imagine une variante après la page 3 ». Les nouvelles pages sont ajoutées à la fin du projet. Parmi les planches existantes, seule la page de travail peut être modifiée.

Dans **Références IA**, choisir **Consulter le récit** pour relire les pages dans l’ordre du chapitre. La mention **Aperçu joint** repère les planches dont la mémoire transmet aussi l’image. **Ouvrir dans Pages et dialogues** mène directement au résumé de la page concernée.

Dans **Pages et dialogues → Résumés des pages**, choisir **Modifier** pour rédiger un résumé à partir d’un extrait ou corriger un résumé existant, même avant le premier envoi. **Enregistrer le résumé** conserve le texte (400 caractères maximum) sans modifier la planche ni envoyer de message.

Pour activer ou désactiver la mémoire, utiliser l’interrupteur à droite de **Mémoire narrative** ou **Inclure dans cette conversation** dans la fenêtre. Ces deux commandes sont synchronisées. Le choix est enregistré dès le changement pour chaque conversation et conservé à la réouverture de l’atelier. La mémoire est activée par défaut.

- Les conversations d’un même compte partagent les résumés de ce brouillon dans Convex. À chaque demande, l’atelier tient compte des pages du canevas, même avant enregistrement. Les planches vides et les calques masqués sont exclus de la mémoire. Une proposition entre dans le récit une fois appliquée au projet. Les anciennes demandes conservent leur périmètre d’origine.
- Le chat reçoit les résumés disponibles, des extraits de texte et jusqu’à quatre aperçus automatiques en plus des pièces jointes manuelles. L’atelier privilégie la dernière planche illustrée, les numéros de page cités et la planche active. Il recherche aussi les noms et lieux évoqués dans les résumés et garde si possible une place pour une planche à résumer. Pour chaque nouveau dessin, l’agent peut sélectionner jusqu’à deux de ces aperçus. Les retouches conservent leurs références habituelles.
- Le modèle résume jusqu’à quatre pages par réponse. Sur un long projet, la mémoire s’enrichit au fil des demandes. Le contenu supplémentaire peut augmenter la consommation de jetons. Aucun appel de fond payant n’est lancé.
- Quand une planche change, son extrait et son aperçu sont actualisés. Le modèle peut renouveler un résumé automatique. Les résumés rédigés ou corrigés manuellement restent associés à la planche, même si elle est temporairement vide.
