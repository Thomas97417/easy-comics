# Créer et retoucher des illustrations avec l’agent

[← Documentation de Trame](../../README.md#documentation)

Depuis une [conversation](conversation.md), vous pouvez [annoter la planche](#annoter-avec-lia), [examiner le découpage](#examiner-les-changements) puis [vérifier le rendu](#mode-directeur).

## De la demande à la planche

Pour créer une ou plusieurs pages, l’agent vérifie le découpage avant de dessiner. Pour chaque illustration, il peut reprendre jusqu’à trois dessins déjà terminés de la même demande pour retrouver un personnage ou un décor. Le [mode Directeur](#mode-directeur) ajoute une vérification visuelle des pages composées.

L’agent choisit le nombre d’appels de chat nécessaires à la préparation. En mode Directeur, il fait de même pour examiner le rendu et comparer les versions. Chaque appel consomme du quota Trame ou peut être facturé par le fournisseur personnel. Vous pouvez suspendre la préparation ou l’analyse après l’appel en cours. Chaque retouche confirmée correspond à une nouvelle image facturable, même si vous conservez l’original.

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

## Annoter avec l’IA

Dans l’en-tête de l’atelier, cliquer sur **Annoter avec l’IA**, à côté d’**Aperçu**. Cliquer ensuite sur la planche, un calque, une page ou une commande de l’interface. Sur le canevas, la note indique la position en pixels sur la planche et le calque visé. Si la demande concerne plusieurs pages existantes, la barre indique laquelle l’agent peut modifier. Les autres servent de référence.

Dans la fenêtre de découpage, le même bouton permet de cibler une illustration, un dialogue ou un texte. Le contour orange indique la zone ciblée. Le titre et les marges permettent de choisir la case entière.

Annoter un dessin, une case ou un groupe joint les images visibles correspondantes. Dans le découpage, seules les illustrations déjà générées peuvent être jointes. Une note sur un texte, une bulle, une commande de l’interface ou la planche entière n’ajoute aucune image. La mémoire narrative et les pièces jointes manuelles restent indépendantes.

La barre flottante et le chat affichent les miniatures des images jointes. Cliquer sur une miniature pour l’agrandir ou sur sa croix pour retirer uniquement l’image et conserver les consignes. Un même dessin visé par plusieurs annotations ou suggestions apparaît une seule fois. Au-delà de quatre images, seules les quatre premières sont jointes et toutes les notes sont transmises.

Après l’envoi, les miniatures restent consultables sous le message dans l’historique de la conversation. Cliquer sur une miniature pour revoir la version envoyée, même après une retouche du dessin dans l’atelier.

Pour viser la planche entière, cliquer sur l’icône de feuille dans la barre flottante en bas de l’écran. Dans la bulle, écrire ou dicter la modification puis valider avec la coche ou la touche Entrée. Cliquer sur un repère numéroté pour modifier la demande.

Dans la barre flottante, cliquer sur le compteur pour relire, corriger ou retirer les annotations. L’œil masque les repères et la corbeille efface les annotations de l’atelier ou du découpage ouvert après confirmation. La croix de la barre ou la touche Échap quitte le mode annotation et garde le brouillon.

**Envoyer** transmet toutes les annotations de la conversation en une seule demande. Les textes et les pièces jointes en attente dans le champ du chat restent dans le brouillon. Pour les joindre à la demande, ouvrir le compteur et choisir **Voir dans le chat**, puis envoyer le message depuis le chat.

## Examiner les changements

Ouvrir le découpage depuis le chat ou, en mode **Aperçu**, cliquer sur **Examiner** au-dessus du canevas. La fenêtre affiche une case à la fois. Sur une planche à plusieurs cases, choisir une case dans la miniature ou dans la barre de navigation sur mobile. Pour les nouvelles illustrations, l’agent fournit un résumé en français avec le prompt. **Prompt complet** permet de consulter les consignes de génération. Si le résumé manque ou si le prompt a été modifié, le découpage affiche directement le prompt ou un extrait.

Tout est inclus par défaut. **Modifier** permet de décocher des éléments et, avant la génération, de corriger les prompts et les textes. Les cadres et le regroupement des calques se règlent dans **Options de la planche**. L’estimation suit les illustrations sélectionnées. **Enregistrer** conserve les choix pour la proposition en cours. **Annuler** restaure les choix précédents. Retirer une case conserve la position des autres cases. Rétablir un élément réactive les créations dont il dépend.

**Générer** lance les illustrations retenues et joint les sources de retouche manquantes. Si seuls les dialogues restent, choisir **Continuer sans image**. Retirer une image déjà générée évite de l’insérer dans le projet, sans annuler son coût. Le mode **Automatique** applique les changements au projet inchangé dès qu’ils sont prêts.

### Modifier les calques et le lettrage

L’agent peut modifier les calques déverrouillés de la planche active. Indiquer une case, citer un dialogue ou annoter une bulle suffit si la cible est identifiable. La sélection seule adapte les exemples de demande. Elle ne désigne aucune cible pour l’agent et ne joint aucune image. Un groupe verrouillé protège tous ses descendants.

L’agent peut découper une case, dessiner son contour, y placer des calques sous un masque d’écrêtage et changer leur ordre. Les effets, trames et onomatopées restent modifiables dans l’atelier. On peut préciser la direction des traits, la densité des points, la courbure des lettres ou la couleur du contour, sans relancer la génération de l’illustration.

Pour une onomatopée, donnez à l’agent le texte exact ou laissez-le imaginer le bruitage de la scène, dans la limite de 120 caractères. Il peut personnaliser les 48 styles de l’atelier ou définir directement le lettrage. Vous pouvez aussi lui demander de réécrire un son en conservant son apparence.

> Dans la deuxième case, fais entendre le freinage du train sur les rails mouillés. Invente un son qui s’étire puis s’interrompt brusquement. Incline les lettres dans le sens du mouvement et laisse le visage dégagé.

L’agent dispose du [catalogue de polices de l’atelier](../guides/atelier.md#choisir-une-police). Il peut choisir selon le style de la BD, l’ambiance de la scène, la voix du personnage et l’émotion de la réplique. Il peut s’appuyer sur les fiches de personnages et de styles ainsi que sur les polices déjà utilisées dans la planche active. Vous pouvez aussi lui indiquer une police par son nom.

> Dans ce webtoon de science-fiction, donne une voix mécanique à l’ordinateur de bord et une écriture plus intime aux pensées de Léa. Garde sa police de dialogue habituelle, même quand elle panique.

L’agent peut retoucher les points et les angles du tracé manga, régler l’irrégularité, passer au crayon ou déplacer la queue le long du contour. Les deux répliques d’une double bulle partagent la même police. L’agent peut déplacer et redimensionner chaque moitié, inverser le sens de lecture et régler les tailles de texte séparément. Le mode **Aperçu** montre ces changements sur la planche avant validation.

> Dans la double bulle, agrandis celle du bas et passe sa réplique à 28 px. Garde la bulle du haut telle quelle. Déplace la queue vers la droite en conservant sa forme.

## Continuité et composition

Dans le découpage, ouvrir **Prompt et repères de continuité** pour vérifier les personnages visibles, le décor et les détails à reprendre des références lorsque l’agent les a indiqués. Modifier le prompt retire les repères de cette case pour éviter de réintroduire des consignes périmées.

Après validation, l’agent adapte les références à chaque dessin. Il utilise les fiches de style actives, les fiches des personnages présents, les images jointes ou sélectionnées pertinentes et les aperçus du récit disponibles. Il peut aussi transmettre au fournisseur d’illustrations jusqu’à trois dessins déjà terminés de la même demande pour retrouver un personnage ou un lieu, même après un changement de page. La sélection suit les cases retenues et les images réellement terminées lors d’une reprise. Une retouche garde son image source en première position.

Pour une création, l’agent peut relire le découpage et proposer les onomatopées ou effets manquants dans les cases illustrées. Ces éléments restent des calques modifiables. Les emplacements du lettrage et des impacts guident le dessin dès la génération.

Le contrôle local du rendu s’effectue dans l’atelier avant application, sans appel de modèle supplémentaire. Il compare le lettrage ajouté avec les masques de cases, les autres textes et les points d’impact. Sur un nouveau panorama, une diagonale peut se décaler pour éviter une zone très contrastée si l’agent a explicitement indiqué que cette découpe était libre. Les découpes sans indication conservent leurs coordonnées. Survoler **Rendu vérifié** pour voir les ajustements. Si un problème persiste, **Rendu à vérifier** invite à examiner la planche, y compris en mode automatique. Ce contrôle par échantillonnage ne reconnaît ni les visages ni le sens de la scène.

## Mode Directeur

Pour une seule demande, activer **Vérifier le rendu avec le Directeur** avant de valider les illustrations. Pour toute la conversation, ouvrir **Aperçu** ou **Auto** sous le message, puis choisir **Directeur** dans **Composition**. **Standard** reste le choix par défaut.

Le modèle de conversation reçoit les illustrations, jusqu’à quatre références visuelles, le rendu des pages concernées avec leurs calques visibles, les positions des éléments et les alertes locales. Il vérifie les raccords et peut ajuster le cadrage, les effets, les sons et le lettrage des nouveaux éléments. Si une variante est créée, il compare les deux rendus. Choisir un modèle capable de lire des images.

Le Directeur peut réaliser l’analyse et la comparaison en plusieurs étapes. Il décide quand conclure. Chaque étape supplémentaire exige une avancée vérifiable sur un nouvel élément du découpage. Les étapes validées sont enregistrées avant la suite. Chaque appel dispose de 220 secondes et d’une tâche distincte surveillée pendant cinq minutes. Le serveur vérifie le quota Trame avant chaque appel.

### Reprendre une analyse ou une comparaison

**Arrêter après cet appel** conserve le travail validé. Après une pause ou une interruption, choisir **Reprendre l’analyse** ou **Reprendre la comparaison**, éventuellement avec un autre modèle. L’atelier recrée les aperçus temporaires, qui expirent au bout d’une heure, et vérifie que les rendus correspondent toujours à la sauvegarde. La reprise conserve les réglages vérifiés et les illustrations déjà réalisées, y compris les retouches. Un appel interrompu peut avoir été facturé. Il ne sera pas relancé automatiquement.

### Valider les retouches

Si une incohérence concerne le dessin lui-même, le Directeur indique la correction proposée pour chaque illustration. Cocher uniquement les dessins à reprendre et confirmer le nombre de retouches, ou choisir **Continuer sans retouche**. Chaque retouche confirmée lance une nouvelle génération, facturable même si vous conservez l’original. Les autres dessins signalés sont exclus des modèles visuels de la retouche. Le premier échec arrête la série sans relance automatique.

Utiliser **Comparer avant / après** pour consulter les observations, télécharger chaque PNG et choisir une version. **Appliquer** valide la version sélectionnée. En mode **Automatique**, l’atelier peut appliquer la version recommandée si le projet est inchangé et sans alerte. Un raccord signalé demande toujours une validation manuelle. Si la comparaison échoue après une retouche réussie, les deux rendus restent disponibles. La préparation des rendus reprend à la réouverture de la conversation si l’atelier était fermé.

Pour une création autonome déjà appliquée sur une seule page, **Recomposer avec Directeur** reprend la demande, ses annotations, le plan initial et les mêmes fichiers sur une nouvelle page. Cette reprise fonctionne sans générer d’image et présente toujours un aperçu.
