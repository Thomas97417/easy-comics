import { useNavigate } from "@tanstack/react-router";
import { FilePlus2, Layers3, Plus } from "lucide-react";
import { useState } from "react";
import { NewProject } from "@/components/studio/projects/new-project";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { newChapterSearch } from "@/lib/comic/studio-session";
import { cn } from "@/lib/utils";
import { creationMenu } from "./creation-ui";

export function NewCreation({ series, onCreateSeries }: { series?: OwnedSeries[]; onCreateSeries: () => void }) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={!series}
          render={<Button variant="brand" className="mr-0.5 mb-0.5 h-9 rounded-lg px-3 text-[13px] font-bold shadow-[2px_2px_0_var(--foreground)] @max-[24rem]/projects:px-2 pointer-coarse:h-11" />}
        >
          <Plus aria-hidden="true" strokeWidth={2.5} /> Créer
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={cn("w-52", creationMenu)}>
          <DropdownMenuItem onClick={() => setCreating(true)}><FilePlus2 /> Projet sans série</DropdownMenuItem>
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
      {creating && <Dialog open onOpenChange={setCreating}>
        <NewProject dialog="new" onOpen={search => void navigate({ to: "/atelier", search })} />
      </Dialog>}
    </>
  );
}
