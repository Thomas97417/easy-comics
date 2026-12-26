import { Ellipsis, Plus, X } from "lucide-react";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { IconButton } from "../studio-controls";
import { ProjectNavigation, type RowAction } from "./project-navigation";
import type { ProjectTab } from "./project-tab";

type Props = {
  tab: ProjectTab;
  current: boolean;
  title: string;
  activate: () => void;
  close?: () => void;
};

// Le groupe reste accessible en tabulant et sur les écrans sans survol.
export const rowActionClass = "size-7 shrink-0 hover:bg-foreground/10 hover:text-foreground pointer-coarse:size-8";
export const revealActions = "w-auto opacity-100 pointer-fine:w-0 pointer-fine:opacity-0 pointer-fine:overflow-hidden group-hover/project:w-auto group-hover/project:opacity-100 group-focus-within/project:w-auto group-focus-within/project:opacity-100 group-has-[[data-popup-open]]/project:w-auto group-has-[[data-popup-open]]/project:opacity-100";

export function ProjectRowActions({ tab, current, title, activate, close }: Props) {
  const setTools = useContext(ProjectNavigation)?.setTools;
  const target = useRef<HTMLDivElement>(null);
  const [action, setAction] = useState<RowAction>();

  useLayoutEffect(() => {
    if (!current || !target.current || !setTools) return;
    setTools({ id: tab.id, target: target.current, action, setAction });
    return () => setTools(null);
  }, [current, tab.id, setTools, action]);

  useLayoutEffect(() => {
    if (!current) setAction(undefined);
  }, [current]);

  function request(next: RowAction) {
    setAction(next);
    if (!current) activate();
  }

  return (
    <>
      <div className="contents" ref={target} />
      <div className={"col-start-3 row-start-1 flex items-center " + revealActions}>
        {!current && (
          <IconButton label={"Options du projet · " + title} className={rowActionClass}
            onClick={() => request("menu")}>
            <Ellipsis />
          </IconButton>
        )}
        <IconButton label={"Nouvelle conversation · " + title} className={rowActionClass}
          onClick={() => request("chat")}>
          <Plus />
        </IconButton>
        {close && (
          <IconButton label={"Fermer " + title} className={rowActionClass}
            disabled={tab.info?.saveStatus === "saving"} onClick={close}>
            <X className="size-3.5" />
          </IconButton>
        )}
      </div>
    </>
  );
}
