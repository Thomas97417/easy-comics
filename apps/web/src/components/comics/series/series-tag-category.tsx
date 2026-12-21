import type { seriesTagGroups } from "@my-better-t-app/backend/series-tags";
import {
  BookOpen, ChevronDown, Coffee, Drama, Fingerprint, Ghost, Heart, Landmark, PanelsTopLeft,
  Rocket, Swords, Trophy, UserRound, WandSparkles, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import "./series-tag-category.css";

type Category = typeof seriesTagGroups[number]["label"];

const categories = {
  Genres: [PanelsTopLeft, "text-orange-500"],
  "Manga et publics": [BookOpen, "text-violet-500"],
  "Fantasy et magie": [WandSparkles, "text-blue-500"],
  "Science et futur": [Rocket, "text-teal-500"],
  "Combat et progression": [Swords, "text-amber-500"],
  "Personnages et destins": [UserRound, "text-fuchsia-500"],
  "Amour et relations": [Heart, "text-rose-500"],
  "Époques et lieux": [Landmark, "text-lime-600"],
  "Créatures et esprits": [Ghost, "text-purple-500"],
  "Société et quotidien": [Coffee, "text-yellow-600"],
  "Crime et suspense": [Fingerprint, "text-red-500"],
  "Arts et sports": [Trophy, "text-cyan-500"],
  Ambiances: [Drama, "text-indigo-500"],
} satisfies Record<Category, [LucideIcon, string]>;

export function SeriesTagCategory({ label, count, total, discover, searching, children }: {
  label: Category;
  count: number;
  total: number;
  discover: boolean;
  searching: boolean;
  children: ReactNode;
}) {
  const [Icon, tint] = categories[label];
  if (discover) return (
    <div>
      <h3 className={cn("tag-category relative isolate mb-2 flex min-h-10 items-center gap-2 overflow-hidden rounded-lg px-2.5 py-1.5", tint)}>
        <span className="tag-category-icon relative grid size-6 shrink-0 place-items-center">
          <Icon className="size-[18px] -rotate-6 text-foreground" aria-hidden="true" />
        </span>
        <span className="text-[13px] font-bold text-foreground">{label}</span>
        <span aria-hidden="true" className={cn(
          "ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
          count ? "bg-secondary text-secondary-foreground" : "bg-card/85 text-muted-foreground",
        )}>
          {count ? `${count} / ${total}` : total}
        </span>
      </h3>
      {children}
    </div>
  );
  if (searching) return (
    <div>
      <h3 className="py-3 text-xs font-semibold text-muted-foreground">{label}</h3>
      {children}
    </div>
  );
  return (
    <Collapsible defaultOpen={label === "Genres"}>
      <CollapsibleTrigger
        className="group flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-sm px-0.5 py-2 text-left text-[13px] font-semibold outline-offset-[-2px] hover:text-primary"
      >
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {label}
        <span aria-hidden="true" className="ml-auto text-xs font-medium text-muted-foreground tabular-nums">
          {count ? <b className="text-primary">{count} / {total}</b> : total}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}
