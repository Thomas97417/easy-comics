import { Link } from "@tanstack/react-router";
import { BookCheck, Bookmark, BookOpen, Folders, History, ListChecks, Sparkles, Star } from "lucide-react";
import { libraryViews, type LibraryView } from "@/lib/comic/library";
import { cn } from "@/lib/utils";

export const sections = {
  "en-cours": {
    label: "En cours", title: "En cours de lecture", icon: BookOpen,
    empty: "Aucune lecture en cours", detail: "Commencez un chapitre pour le retrouver ici à la page où vous vous êtes arrêté.",
  },
  nouveautes: {
    label: "Nouveautés", title: "Nouveaux chapitres non lus", icon: Sparkles,
    empty: "Aucun nouveau chapitre à lire", detail: "Vous retrouverez ici les nouveaux chapitres des séries que vous lisez ou suivez.",
  },
  "plus-tard": {
    label: "À lire plus tard", title: "À lire plus tard", icon: Bookmark,
    empty: "Aucune série en attente", detail: "Sur la fiche d’une série, ouvrez « Bibliothèque » et cochez « À lire plus tard ».",
  },
  terminees: {
    label: "Terminées", title: "Séries terminées", icon: BookCheck,
    empty: "Aucune série terminée", detail: "Les séries dont vous avez lu le dernier chapitre disponible apparaîtront ici.",
  },
  favoris: {
    label: "Favoris", title: "Favoris", icon: Star,
    empty: "Aucun favori", detail: "Cochez « Favoris » dans le menu Bibliothèque d’une série pour la garder à portée de main.",
  },
  suivies: {
    label: "Séries suivies", title: "Séries suivies", icon: ListChecks,
    empty: "Vous ne suivez aucune série", detail: "Choisissez « Suivre » sur la fiche d’une série pour être prévenu à chaque parution.",
  },
  historique: {
    label: "Historique", title: "Historique de lecture", icon: History,
    empty: "Votre historique est vide", detail: "Les chapitres ouverts avec ce compte apparaîtront ici, du plus récent au plus ancien.",
  },
  collections: {
    label: "Collections", title: "Mes collections", icon: Folders,
    empty: "Cette collection est vide", detail: "Ouvrez « Bibliothèque » sur la fiche d’une série et cochez le nom de cette collection.",
  },
};

export function LibraryNavigation({ active }: { active: LibraryView }) {
  return (
    <nav aria-label="Rubriques de la bibliothèque"
      className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-1.5 sm:grid-cols-4 lg:grid-cols-1 lg:gap-1.5 lg:p-2">
      {libraryViews.map(view => {
        const { label, icon: Icon } = sections[view];
        return (
          <Link key={view} to="/bibliotheque" search={view === "en-cours" ? {} : { vue: view }}
            resetScroll={false} activeOptions={{ exact: true }}
            aria-current={view === active ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-2 rounded-lg px-2 text-[13px] font-semibold tracking-tight sm:px-3 lg:min-h-11 lg:gap-3 lg:text-sm",
              view === active ? "bg-accent text-accent-foreground" : "hover:bg-muted",
            )}>
            <Icon className={cn("size-4 shrink-0 lg:size-[18px]", view !== active && "text-muted-foreground")} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
