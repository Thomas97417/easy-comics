import { ChevronLeft, ChevronRight, SquarePen } from "lucide-react";
import { useContext } from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { AnnotateButton } from "./agent/annotations/button";
import { StudioAnnotationContext } from "./agent/annotations/mode";
import { ProjectTabContext } from "./projects/project-tab";
import { IconButton } from "./studio-controls";
import { AddView, DisplayControls, SplitMenu } from "./views/view-menu";
import { ViewTabs, navigateTabs, type ViewTabProps } from "./views/view-tabs";

type Props = ViewTabProps & { onStart: () => void };

function Navigation({ views, onStart }: Pick<Props, "views" | "onStart">) {
  const tab = useContext(ProjectTabContext);
  return (
    <div className="mr-1 flex shrink-0 items-center text-muted-foreground @min-[650px]/bar:mr-2">
      {tab && <SidebarTrigger className="size-8 rounded-lg text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted" />}
      <div className={cn("flex items-center", !views.left && "@max-[660px]/bar:hidden")}>
        <IconButton label="Vue précédente" disabled={!views.back} onClick={views.back}
          className="w-7 rounded-lg hover:text-foreground disabled:opacity-35">
          <ChevronLeft />
        </IconButton>
        <IconButton label="Vue suivante" disabled={!views.forward} onClick={views.forward}
          className="w-7 rounded-lg hover:text-foreground disabled:opacity-35">
          <ChevronRight />
        </IconButton>
      </div>
      <IconButton label={tab ? "Créer une conversation" : "Nouvelle conversation"}
        onClick={onStart} className={cn("rounded-lg hover:text-foreground", !views.left && "@max-[352px]/bar:hidden")}>
        <SquarePen />
      </IconButton>
    </div>
  );
}

export function StudioHeader({ onStart, ...props }: Props) {
  const annotations = useContext(StudioAnnotationContext);
  const { views, editor } = props;
  const navigation = <Navigation views={views} onStart={onStart} />;
  const annotate = annotations && (
    <AnnotateButton active={annotations.active} disabled={!editor.ready}
      onClick={() => {
        if (annotations.active) return annotations.finish();
        views.inspectCanvas();
        annotations.start();
      }} />
  );
  return (
    <header ref={annotations?.header} className="relative z-10 h-12 min-w-0 border-b bg-background">
      <div role="group" aria-label="Vues du projet" data-studio-views="" onKeyDown={navigateTabs}
        className="grid h-full min-w-0 grid-cols-1" style={{ gridTemplateColumns: views.columns }}>
        {views.left && (
          <>
            <div className="@container/bar flex min-w-0 items-center gap-1 px-2">
              {navigation}
              <ViewTabs {...props} pinned />
              <div className="flex shrink-0 items-center">{annotate}<SplitMenu views={views} /></div>
            </div>
            <div aria-hidden="true" className="bg-border" />
          </>
        )}
        <div className="@container/bar flex min-w-0 items-center gap-1 px-1 @min-[460px]/studio:px-2">
          {!views.left && navigation}
          <div className="@container/strip flex min-w-0 flex-1 items-center gap-1">
            <ViewTabs {...props} />
            <AddView views={views} onStart={onStart} />
          </div>
          {!views.left && <div className="ml-auto flex shrink-0 items-center">{annotate}</div>}
          <DisplayControls views={views} />
        </div>
      </div>
    </header>
  );
}
