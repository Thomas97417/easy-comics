import { createFileRoute } from "@tanstack/react-router";
import { Bell, Library } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
import { Activity } from "@/components/comics/notifications/activity";
import { ChapterEmails } from "@/components/comics/notifications/chapter-emails";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notifications")({
  validateSearch: (search): { vue?: "series" } => search.vue === "series" ? { vue: "series" } : {},
  loaderDeps: ({ search }) => ({ vue: search.vue }),
  loader: ({ context, deps, preload }) => {
    if (preload && !deps.vue) context.privatePrefetch.notifications();
  },
  head: () => ({ meta: [{ title: "Notifications — Trame" }] }),
  component: NotificationsPage,
});

const tabStyle = "comic-type h-12 flex-none gap-2 px-2 text-lg after:bg-brand group-data-horizontal/tabs:after:-bottom-0.5 sm:px-4 sm:text-xl";

function NotificationsPage() {
  const { vue } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <main>
      <ComicPageIntro title="Notifications" />
      <div className={cn(comicWidth, "pt-4 pb-10 sm:pt-6 sm:pb-14")}>
        <Tabs
          value={vue ?? "activite"}
          onValueChange={value => void navigate({ search: value === "series" ? { vue: "series" } : {}, resetScroll: false })}
          className="max-w-4xl gap-5 sm:gap-6"
        >
          <TabsList aria-label="Notifications" variant="line" className="w-full justify-start gap-3 border-b p-0 group-data-horizontal/tabs:h-auto sm:gap-5">
            <TabsTrigger value="activite" className={tabStyle}>
              <Bell aria-hidden="true" />Activité
            </TabsTrigger>
            <TabsTrigger value="series" className={tabStyle}>
              <Library aria-hidden="true" />Séries suivies
            </TabsTrigger>
          </TabsList>
          <TabsContent value="activite" className="text-base"><Activity /></TabsContent>
          <TabsContent value="series" className="text-base"><ChapterEmails /></TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
