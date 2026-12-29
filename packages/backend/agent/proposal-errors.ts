// Only these fixed diagnostics may appear in the public activity log. SDK
// messages can contain complete cards, dialogue or private identifiers.
export const proposalErrors = {
  duplicate: "Une seule modification par identifiant.",
  id: "Identifiant inconnu ou déjà utilisé. Les créations nécessitent le préfixe « new: ».",
  title: "Titre manquant sur une nouvelle carte.",
  scope: "Le numéro de chapitre est réservé à la série. Les liens vers une page ou une carte de série sont réservés au chapitre.",
  page: "Page introuvable.",
  origin: "Carte de série indisponible pour ce chapitre.",
  destination: "Indique le numéro du chapitre cible avec scope chapter.",
  current: "Ce chapitre est déjà ouvert. Utilise la trame active.",
  destinationPage: "Une carte du chapitre cible fait référence à une page. Retire cette référence de la carte.",
  destinationNode: "Une carte réutilise un identifiant de la trame ouverte. Donne-lui un nouvel identifiant et adapte ses liens.",
  destinationThread: "Un fil réutilise un identifiant de la trame ouverte. Utilise le fil principal ou crée un nouveau fil.",
  destinationNumber: "Une carte indique un autre numéro que le chapitre cible. Indique le numéro uniquement sur la proposition.",
  destinationLink: "Un lien sort du chapitre cible. Relie uniquement les nouvelles cartes de cette proposition.",
  destinationLane: "Le fil de cette carte est absent du chapitre cible. Utilise le fil principal ou déclare le fil dans la proposition.",
  thread: "Fil inconnu.",
  endpoint: "Lien invalide, carte de départ ou d’arrivée inconnue.",
  loop: "Une carte ne peut pas être reliée à elle-même.",
  duplicateLink: "Lien répété entre deux cartes.",
  capacity: "La trame dépasse ses limites. Réduis le nombre de cartes ou de liens.",
  number: "Numéro de fiche inconnu, incompatible ou répété.",
  name: "Fiche déjà présente. Pour la modifier, utilise son numéro.",
  description: "Description de fiche manquante.",
  cards: "Maximum huit fiches visuelles et 1 500 caractères par description.",
  unchanged: "Aucun changement.",
  size: "Proposition trop longue. Réduis le nombre de modifications.",
};

const fields = new Map([
  ["targetChapter", "Numéro du chapitre cible invalide"], ["chapterTitle", "Titre du chapitre invalide"],
  ["scope", "Trame non partagée ou non précisée"], ["summary", "Résumé vide ou trop long"],
  ["nodes", "Format des cartes invalide"], ["type", "Type de carte inconnu"],
  ["id", "Identifiant manquant ou invalide"], ["title", "Titre de carte vide ou trop long"],
  ["thread", "Identifiant du fil invalide"], ["threads", "Format des fils invalide"],
  ["color", "Couleur de fil inconnue"], ["body", "Contenu de carte invalide ou trop long"],
  ["character", "Nom de personnage invalide ou trop long"], ["chapter", "Numéro de chapitre invalide"],
  ["pageId", "Identifiant de page invalide"], ["seriesBeatId", "Identifiant de carte de série invalide"],
  ["links", "Format des liens invalide"], ["relation", "Type de lien manquant ou inconnu"],
  ["from", "Départ du lien manquant ou invalide"], ["to", "Arrivée du lien manquante ou invalide"],
  ["cards", "Format des fiches invalide"], ["number", "Numéro de fiche manquant ou invalide"],
  ["name", "Nom manquant ou trop long"],
  ["kind", "Type de fiche manquant ou inconnu"], ["description", "Description de fiche invalide"],
]);

export function proposalDetail(error: unknown, field: unknown) {
  const known = Object.values(proposalErrors).find(text => text === error);
  return known ?? (typeof field === "string" ? fields.get(field) : undefined) ?? "Proposition invalide";
}
