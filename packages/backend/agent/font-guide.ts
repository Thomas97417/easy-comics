import { comicFonts, type ComicFont } from "../comic-fonts";
import { font } from "./bubbles";

type FontProfile = {
  appearance: string;
  mood: string;
  emotions: string;
  voice: string;
  style: string;
  usage: string;
};

const profiles = {
  display: {
    appearance: "Barlow Condensed, très gras, étroit et incliné",
    mood: "course contre la montre", emotions: "urgence, détermination",
    voice: "commentateur sportif, héros lancé dans l’action", style: "aventure, sport",
    usage: "titre en mouvement, annonce brève",
  },
  body: {
    appearance: "Inter, sans empattements, gras et régulier",
    mood: "quotidien réaliste", emotions: "calme, retenue",
    voice: "témoin posé, narrateur discret", style: "webtoon contemporain, reportage",
    usage: "dialogue suivi, narration dense, lecture sur mobile",
  },
  caption: {
    appearance: "monospace gras, allure de machine à écrire",
    mood: "enquête, archives", emotions: "suspicion, inquiétude contenue",
    voice: "enquêteur qui consigne les faits", style: "polar, récit documentaire",
    usage: "date, lieu, extrait de rapport ou de dossier",
  },
  "comic-neue": {
    appearance: "lettres arrondies au trait souple et régulier",
    mood: "conversation animée", emotions: "complicité, étonnement",
    voice: "personnages qui échangent naturellement", style: "BD franco-belge, comédie",
    usage: "dialogues courants, y compris les échanges longs",
  },
  "patrick-hand": {
    appearance: "écriture manuscrite droite au trait léger",
    mood: "intimité, douceur", emotions: "timidité, tendresse, hésitation",
    voice: "confident, personnage réservé", style: "tranche de vie, carnet illustré",
    usage: "confidence, mot manuscrit, murmure assez grand pour rester lisible",
  },
  kalam: {
    appearance: "écriture manuscrite grasse et inclinée",
    mood: "souvenir à vif", emotions: "nostalgie, trouble, élan",
    voice: "personnage qui se parle à lui-même", style: "manga intimiste, romance",
    usage: "pensée, lettre personnelle, bruit étouffé",
  },
  bangers: {
    appearance: "capitales irrégulières et obliques",
    mood: "action explosive", emotions: "rage, panique, exaltation",
    voice: "héros qui hurle, adversaire qui défie", style: "comics de super-héros",
    usage: "cri bref, choc, explosion, titre spectaculaire",
  },
  "lilita-one": {
    appearance: "lettres épaisses et rebondies",
    mood: "jeu, fantaisie", emotions: "joie, surprise amusée",
    voice: "farceur, mascotte espiègle", style: "jeunesse, cartoon",
    usage: "titre ludique, exclamation ou bruitage comique",
  },
  anton: {
    appearance: "lettres massives, verticales et serrées",
    mood: "tension lourde", emotions: "menace, colère froide",
    voice: "chef qui donne un ordre sec", style: "thriller, manga de combat",
    usage: "injonction brève, impact sec, grondement mécanique",
  },
  "dm-serif-text": {
    appearance: "empattements marqués, pleins et déliés contrastés",
    mood: "mystère, solennité", emotions: "mélancolie, émerveillement",
    voice: "conteur, oracle, narrateur d’une autre époque", style: "fantasy, récit historique",
    usage: "cartouche narratif, prologue, prophétie",
  },
  "space-mono": {
    appearance: "lettres géométriques grasses à chasse fixe",
    mood: "futur technologique", emotions: "détachement, alerte",
    voice: "robot, ordinateur de bord", style: "science-fiction, cyberpunk",
    usage: "voix synthétique, terminal, transmission courte",
  },
} satisfies Record<ComicFont, FontProfile>;

export const fonts = font.options.map(id => ({ id, name: comicFonts[id].name, ...profiles[id] }));
