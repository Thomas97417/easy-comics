import { useContext } from "react";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { AnnotateButton } from "./agent/annotations/button";
import { StudioAnnotationContext } from "./agent/annotations/mode";
import type { Activity } from "./agent/conversations/activity";
import { ProjectTabContext } from "./projects/project-tab";
import type { StudioViews } from "./views/use-studio-views";
import { ViewTabs } from "./views/view-tabs";

function ShowProjects() {
  const sidebar = useSidebar();
  return sidebar.isMobile || !sidebar.open ? <SidebarTrigger /> : null;
}

export function StudioHeader({ ready, views, activity }: {
  ready: boolean;
  views: StudioViews;
  activity?: Activity;
}) {
  const annotations = useContext(StudioAnnotationContext);
  const tab = useContext(ProjectTabContext);
  return (
    <header ref={annotations?.header}
      className="relative z-10 flex h-13 min-w-0 items-center border-b bg-background px-1 @min-[500px]/studio:px-3">
      <div className="flex flex-1">{tab && <ShowProjects />}</div>
      <ViewTabs views={views} activity={activity} />
      <div className="flex flex-1 justify-end">
        {annotations && (
          <AnnotateButton active={annotations.active} disabled={!ready}
            onClick={() => {
              if (annotations.active) return annotations.finish();
              views.inspectCanvas();
              annotations.start();
            }} />
        )}
      </div>
    </header>
  );
}
