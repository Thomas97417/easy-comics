import {
  AlignCenter, Crop, Eye, Image, LayoutGrid, MessageCircle, Pencil, ScanLine, Scissors, Type, Zap,
  type LucideIcon,
} from "lucide-react";
import { panelFrame } from "@/lib/comic/layer-stack";
import type { LayerEntry } from "@/lib/comic/model";

export type PromptExample = { icon: LucideIcon; label: string; prompt: string };

export function promptExamples(selection: LayerEntry[], editable: boolean, annotated: boolean): PromptExample[] {
  if (annotated) return [
    { icon: ScanLine, label: "Limiter les modifications", prompt: "Modifie uniquement les éléments annotés." },
    { icon: Eye, label: "Demander un avis", prompt: "Donne-moi ton avis sur mes annotations sans modifier la planche." },
    { icon: Pencil, label: "Préciser une consigne", prompt: "Pour l’ensemble de mes annotations, " },
  ];

  const [entry] = selection;
  if (!entry) return [
    { icon: LayoutGrid, label: "Créer une planche", prompt: "Crée une planche de 3 cases avec des dialogues. L’histoire se déroule " },
    { icon: MessageCircle, label: "Écrire un dialogue", prompt: "Écris un dialogue entre " },
    { icon: Image, label: "Générer une image", prompt: "Génère une illustration de " },
    { icon: ScanLine, label: "Modifier une case", prompt: "Dans la case " },
  ];

  const review = { icon: Eye, label: "Vérifier la lisibilité", prompt: "Vérifie la lisibilité de la sélection sans modifier la planche." };
  if (!editable) return [
    review,
    { icon: MessageCircle, label: "Demander conseil", prompt: "Sans modifier les calques, comment améliorer la sélection pour " },
  ];

  const edit = { icon: Pencil, label: "Modifier la sélection", prompt: "Sur la sélection, " };
  const layer = entry.kind === "group" ? panelFrame(entry) ?? entry : entry;
  if (selection.length > 1 || layer.kind === "group") return [
    { icon: LayoutGrid, label: "Vérifier les chevauchements", prompt: "Repère les chevauchements gênants dans la sélection." },
    review, edit,
  ];

  switch (layer.kind) {
    case "bubble": return [
      { icon: Scissors, label: "Raccourcir la réplique", prompt: "Raccourcis la réplique de la bulle sélectionnée en gardant le même ton." },
      { icon: MessageCircle, label: "Rendre le dialogue plus naturel", prompt: "Rends la réplique de cette bulle plus naturelle sans changer son sens." },
      { icon: Type, label: "Ajuster la bulle au texte", prompt: "Ajuste la taille de cette bulle pour que le texte tienne sans déborder." },
      edit,
    ];
    case "image": return [
      { icon: Crop, label: "Modifier le cadrage", prompt: "Recadre l’image sélectionnée sans la redessiner pour " },
      { icon: Image, label: "Retoucher l’image", prompt: "Retouche uniquement l’image sélectionnée pour " },
      { icon: Zap, label: "Ajouter des lignes de vitesse", prompt: "Ajoute des lignes de vitesse sur un calque séparé dans l’image sélectionnée." },
      edit,
    ];
    case "panel": return [
      { icon: Image, label: "Illustrer la case", prompt: "Illustre la case sélectionnée avec " },
      { icon: Scissors, label: "Diviser la case", prompt: "Découpe la case sélectionnée en deux en diagonale, avec un espace de 16 px." },
      { icon: MessageCircle, label: "Ajouter une bulle", prompt: "Dans la case sélectionnée, ajoute une bulle qui dit " },
      edit,
    ];
    case "text": return [
      layer.sound
        ? { icon: Zap, label: "Accentuer l’onomatopée", prompt: "Accentue la courbure et le relief de l’onomatopée sélectionnée." }
        : { icon: Type, label: "Corriger le texte", prompt: "Corrige l’orthographe et la ponctuation du texte sélectionné." },
      { icon: AlignCenter, label: "Centrer le texte", prompt: "Centre le texte sélectionné dans son cadre." },
      review, edit,
    ];
    case "effect": return [
      { icon: Zap, label: "Renforcer l’effet", prompt: "Augmente la densité de l’effet sélectionné." },
      { icon: Eye, label: "Atténuer l’effet", prompt: "Réduis l’opacité de l’effet sélectionné de moitié." },
      edit,
    ];
  }
}
