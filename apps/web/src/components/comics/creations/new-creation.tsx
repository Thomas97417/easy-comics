import { useNavigate } from "@tanstack/react-router";
import { FilePlus2, Layers3, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { newChapterSearch } from "@/lib/comic/studio-session";
import { cn } from "@/lib/utils";
import { collectionCreateButton } from "../comic-layout";
import { creationMenu } from "./creation-ui";

export function NewCreation({ series, onCreateSeries }: { series?: OwnedSeries[]; onCreateSeries?: () => void }) {
  const navigate = useNavigate();
  const createProject = () => void navigate({ to: "/atelier", search: { nouveau: true } });

  if (!onCreateSeries) {
    return (
      <Button variant="brand" className={collectionCreateButton} onClick={createProject}>
        <Plus aria-hidden="true" strokeWidth={2.5} /> Créer
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!series}
        render={<Button variant="brand" className={collectionCreateButton} />}
      >
        <Plus aria-hidden="true" strokeWidth={2.5} /> Créer
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("w-52", creationMenu)}>
        <DropdownMenuItem onClick={createProject}>
          <FilePlus2 /> Projet sans série
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCreateSeries}><Layers3 /> Nouvelle série</DropdownMenuItem>
        {!!series?.length && <DropdownMenuSub>
          <DropdownMenuSubTrigger><Plus /> Nouveau chapitre</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className={cn("max-h-72 w-52 overflow-y-auto", creationMenu)}>
            {series.map(item => (
              <DropdownMenuItem key={item._id} className="wrap-anywhere"
                onClick={() => void navigate({ to: "/atelier", search: newChapterSearch(item) })}>
                {item.title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
