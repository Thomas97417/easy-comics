import { CatchBoundary, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { periods, type Period } from "@my-better-t-app/backend/creator-metrics";
import { dayMs, utcDay } from "@my-better-t-app/backend/time";
import { useConvexAuth } from "convex/react";
import { ArrowLeft, BookOpen, ChartNoAxesCombined } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import { creatorReport } from "@/lib/comic/creator-dashboard";
import { dashboardAudience, dashboardChapters } from "@/lib/comic/route-lists";
import { cn } from "@/lib/utils";
import { collectionNavButton, ComicCollectionHeader, ComicEmpty, ComicLoading } from "../comic-layout";

const Report = lazy(() => import("./report"));
const loading = <ComicLoading label="Chargement des statistiques…" />;

function useToday() {
  const [today, setToday] = useState(() => utcDay(Date.now()));
  useEffect(() => {
    const update = () => setToday(utcDay(Date.now()));
    const timer = window.setTimeout(update, Math.max(1, (today + 1) * dayMs - Date.now() + 50));
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [today]);
  return today;
}

export default function Dashboard({ period }: { period: Period }) {
  const today = useToday();
  const { isAuthenticated, isLoading } = useConvexAuth();

  return (
    <>
      <ComicCollectionHeader title="Tableau de bord" actionsClassName="@max-[40rem]/toolbar:contents">
        <Link to="/mes-creations" search={{}} activeOptions={{ exact: true }} className={collectionNavButton}>
          <ArrowLeft aria-hidden="true" /> Mes créations
        </Link>
        <nav aria-label="Période des statistiques" className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5 @max-[40rem]/toolbar:w-full">
          {periods.map(days => (
            <Link key={days} to="/mes-creations" search={{ statistiques: days }} replace resetScroll={false}
              aria-current={days === period ? "page" : undefined} activeOptions={{ exact: true, includeSearch: true }}
              className={cn("flex h-8 items-center justify-center rounded-md border px-3 text-[13px] font-semibold whitespace-nowrap transition-colors pointer-coarse:h-10",
                days === period ? "border-border bg-card shadow-sm" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {days} jours
            </Link>
          ))}
        </nav>
      </ComicCollectionHeader>
      {isLoading ? loading : !isAuthenticated ?
        <ComicEmpty icon={BookOpen} title="Connectez-vous pour retrouver vos statistiques."
          action={<Link to="/sign-in" search={{ retour: `/mes-creations?statistiques=${period}` }} className={buttonVariants()}>Se connecter</Link>} />
        : <CatchBoundary getResetKey={() => today} errorComponent={StatsUnavailable}>
          <ReportData today={today} period={period} />
        </CatchBoundary>}
    </>
  );
}

function StatsUnavailable({ reset }: ErrorComponentProps) {
  return <ComicEmpty icon={ChartNoAxesCombined} title="Statistiques indisponibles"
    detail="Impossible de charger les données de lecture pour le moment."
    action={<Button variant="outline" className="rounded-lg" onClick={reset}>Réessayer</Button>} />;
}

function ReportData({ today, period }: { today: number; period: Period }) {
  const chapters = useCompleteRouteList(dashboardChapters, { today });
  const audience = useCompleteRouteList(dashboardAudience, { today });
  const report = chapters && audience && creatorReport(chapters, audience, today, period);

  // Le rapport se télécharge pendant que Convex récupère les deux listes.
  return (
    <Suspense fallback={loading}>
      <Report report={report} />
    </Suspense>
  );
}
