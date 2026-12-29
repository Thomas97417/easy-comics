import {
  AlignCenter, Crop, Eye, Image, LayoutGrid, LibraryBig, MessageCircle, Pencil, ScanLine, Scissors, Type, Users, Waypoints, Zap,
  type LucideIcon,
} from "lucide-react";
import { panelFrame } from "@/lib/comic/layer-stack";
import type { LayerEntry } from "@/lib/comic/model";
import type { Sharing } from "../script/agent-context";

export type PromptExample = { icon: LucideIcon; label: string; prompt: string };

export function promptExamples(selection: LayerEntry[], editable: boolean, annotated: boolean,
  sharing?: Pick<Sharing, "editable" | "canGroup" | "canAttach">): PromptExample[] {
  const { editable: story, canGroup, canAttach } = sharing ?? {};
  if (annotated) return [
    { icon: ScanLine, label: "Limiter les modifications", prompt: "Modifie uniquement les éléments annotés." },
    { icon: Eye, label: "Demander un avis", prompt: "Donne-moi ton avis sur mes annotations sans modifier la planche." },
    { icon: Pencil, label: "Préserver le style", prompt: "Applique mes annotations en conservant le style du dessin et le ton des dialogues." },
  ];

  const [entry] = selection;
  if (!entry) return [
    ...canGroup ? [{
      icon: LibraryBig, label: "Regrouper en série",
      prompt: canAttach
        ? "Cherche dans mes séries celle qui correspond à cette histoire et propose d’y rattacher tous les chapitres liés. Si aucune ne correspond, propose de créer une série. Garde les brouillons privés."
        : "Propose-moi un titre de série à partir de la trame et prépare la création de cette série avec tous les chapitres liés existants. Garde les brouillons privés.",
    }] : [],
    ...canAttach ? [{
      icon: ScanLine, label: "Retrouver ma série",
      prompt: "Compare la trame aux séries de mon compte. Propose de rattacher les brouillons liés à la série qui correspond, sans créer de série ni publier.",
    }] : [],
    {
      icon: LayoutGrid, label: "Créer une planche",
      prompt: "Crée une planche de trois cases avec des dialogues courts et une chute surprenante. Inspire-toi de mon histoire ou invente une scène si le projet est vide.",
    },
    ...story ? [
      { icon: Waypoints, label: "Construire la trame",
        prompt: "Lis la série et le chapitre, puis crée trois cartes liées dans la trame du chapitre. Prépare un retournement avec un indice discret." },
      { icon: Users, label: "Créer les personnages",
        prompt: "Repère les personnages du récit et crée les fiches manquantes avec leur apparence, leurs motivations et leur rôle dans l’histoire." },
    ] : [],
    {
      icon: MessageCircle, label: "Écrire un dialogue",
      prompt: "Écris un dialogue de quatre répliques entre deux personnages dont l’un cache un secret.",
    },
    {
      icon: Image, label: "Générer une image",
      prompt: "Génère une illustration de BD montrant une rue déserte la nuit, avec des néons qui se reflètent dans les flaques.",
    },
    {
      icon: Type, label: "Ajouter un cartouche",
      prompt: "Ajoute un cartouche « Le lendemain matin » en haut à gauche de la première case. Si la planche est vide, crée d’abord cette case.",
    },
  ];

  const layer = entry.kind === "group" ? panelFrame(entry) ?? entry : entry;
  const name = (item: LayerEntry) => {
    const text = "text" in item && item.text.trim();
    const excerpt = text ? ` (${text.length > 45 ? text.slice(0, 45) + "…" : text})` : "";
    return `« ${item.name.trim() || "Sans nom"} »${excerpt}`;
  };
  const names = selection.map(name).join(", ");
  const target = selection.length === 1 ? `le calque ${names}` : `les calques ${names}`;
  const review = {
    icon: Eye, label: "Vérifier la lisibilité",
    prompt: `Sans modifier la planche, vérifie la lisibilité ${selection.length === 1 ? "du calque" : "des calques"} ${names}.`,
  };
  if (!editable) return [
    review,
    { icon: MessageCircle, label: "Demander conseil", prompt: `Propose deux façons de mieux intégrer ${target} à la composition sans modifier la planche.` },
  ];

  const edit = {
    icon: Pencil, label: "Ajuster le placement",
    prompt: `Repositionne ${target} pour éviter les chevauchements gênants sans changer les dimensions des éléments.`,
  };
  if (selection.length > 1 || layer.kind === "group") return [
    { icon: LayoutGrid, label: "Vérifier les chevauchements", prompt: `Repère les chevauchements gênants qui concernent ${target}.` },
    review, edit,
  ];

  const ref = name(layer);
  switch (layer.kind) {
    case "bubble": return [
      { icon: Scissors, label: "Raccourcir la réplique", prompt: `Raccourcis la réplique de la bulle ${ref} en gardant le même ton.` },
      { icon: MessageCircle, label: "Rendre le dialogue plus naturel", prompt: `Rends la réplique de la bulle ${ref} plus naturelle sans changer son sens.` },
      { icon: Type, label: "Ajuster la bulle au texte", prompt: `Ajuste la taille de la bulle ${ref} pour que le texte tienne sans déborder.` },
      edit,
    ];
    case "image": return [
      {
        icon: Crop, label: "Modifier le cadrage",
        prompt: `Recadre l’image ${ref} pour mettre en valeur le sujet principal, sans la redessiner.`,
      },
      {
        icon: Image, label: "Retoucher l’image",
        prompt: `Retouche uniquement l’image ${ref} pour renforcer le contraste entre le sujet et l’arrière-plan tout en conservant le style du dessin.`,
      },
      { icon: Zap, label: "Ajouter des lignes de vitesse", prompt: `Ajoute des lignes de vitesse sur un calque séparé dans l’image ${ref}.` },
      edit,
    ];
    case "panel": return [
      { icon: Image, label: "Illustrer la case", prompt: `Illustre la case ${ref} avec un plan d’ensemble qui situe l’action dans son décor.` },
      { icon: Scissors, label: "Diviser la case", prompt: `Découpe la case ${ref} en deux en diagonale, avec un espace de 16 px.` },
      { icon: MessageCircle, label: "Ajouter une bulle", prompt: `Dans la case ${ref}, ajoute une bulle avec une courte réplique qui fait avancer la scène.` },
      edit,
    ];
    case "text": return [
      layer.sound
        ? { icon: Zap, label: "Accentuer l’onomatopée", prompt: `Accentue la courbure et le relief de l’onomatopée ${ref}.` }
        : { icon: Type, label: "Corriger le texte", prompt: `Corrige l’orthographe et la ponctuation du texte ${ref}.` },
      { icon: AlignCenter, label: "Centrer le texte", prompt: `Centre le texte ${ref} dans son cadre.` },
      review, edit,
    ];
    case "effect": return [
      { icon: Zap, label: "Renforcer l’effet", prompt: `Augmente la densité de l’effet ${ref}.` },
      { icon: Eye, label: "Atténuer l’effet", prompt: `Réduis l’opacité de l’effet ${ref} de moitié.` },
      edit,
    ];
  }
}
