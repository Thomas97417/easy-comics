import { CatchBoundary, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { periods, type Period } from "@my-better-t-app/backend/creator-metrics";
import { dayMs, utcDay } from "@my-better-t-app/backend/time";
import { useConvexAuth } from "convex/react";
import { ArrowLeft, BookOpen, BookOpenCheck, ChartNoAxesCombined, Eye, MoveRight, UserRoundPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { CompactCount } from "@/components/compact-count";
import { ComicEmpty, ComicLoading } from "../comic-layout";
import { Button, buttonVariants } from "@/components/ui/button";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import { creatorReport, rate, type CreatorReport } from "@/lib/comic/creator-dashboard";
import { dashboardAudience, dashboardChapters } from "@/lib/comic/route-lists";
import { fullNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";
import { ReadingBreakdown } from "./reading-breakdown";
import { Rankings } from "./rankings";
import { ViewsChart } from "./views-chart";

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
    <div className="min-w-0 space-y-5 sm:space-y-7">
      <header className="space-y-3">
        <Link to="/mes-creations" search={{}} className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft aria-hidden="true" className="size-4" /> Mes créations
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="comic-type text-[clamp(2.25rem,5vw,4.25rem)]">Tableau de bord<span className="text-brand">.</span></h1>
          <nav aria-label="Période des statistiques" className="flex rounded-lg border bg-muted p-1">
            {periods.map(days => (
              <Link key={days} to="/mes-creations" search={{ statistiques: days }} replace resetScroll={false}
                aria-current={days === period ? "page" : undefined} activeOptions={{ exact: true, includeSearch: true }}
                className={cn("rounded-md px-3 py-2 text-sm font-semibold transition-colors sm:px-4",
                  days === period ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
                {days} jours
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {isLoading ? <ComicLoading label="Chargement des statistiques…" /> : !isAuthenticated ?
        <ComicEmpty icon={BookOpen} title="Connectez-vous pour retrouver vos statistiques."
          action={<Link to="/sign-in" search={{ retour: `/mes-creations?statistiques=${period}` }} className={buttonVariants()}>Se connecter</Link>} />
        : <CatchBoundary getResetKey={() => today} errorComponent={StatsUnavailable}>
          <ReportData today={today} period={period} />
        </CatchBoundary>}
    </div>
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
  if (!chapters || !audience) return <ComicLoading label="Chargement des statistiques…" />;
  return <Report report={creatorReport(chapters, audience, today, period)} />;
}

function Report({ report }: { report: CreatorReport }) {
  const { totals: { views, started, finished, continued, eligible }, newFollowers, allTime, chapters } = report;
  const cards = [
    { icon: Eye, name: "Vues", value: report.since === undefined && allTime > 0 ? "—" : <CompactCount count={views} />, detail: `${fullNumber.format(allTime)} depuis la publication` },
    { icon: UserRoundPlus, name: "Nouveaux abonnés", value: <CompactCount count={newFollowers} />, detail: "Toujours abonnés au profil" },
    { icon: BookOpenCheck, name: "Lectures complètes", value: rate(finished, started),
      detail: started ? `${fullNumber.format(finished)} sur ${fullNumber.format(started)} lectures` : "Aucune lecture mesurée" },
    { icon: MoveRight, name: "Passage à la suite", value: rate(continued, eligible),
      detail: eligible ? `${fullNumber.format(continued)} sur ${fullNumber.format(eligible)} fins avec suite` : "Aucune suite à mesurer" },
  ];
  return (
    <>
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card lg:grid-cols-4">
        {cards.map(({ name, value, icon: Icon, detail }) => (
          <div key={name} className="space-y-1.5 p-3 even:border-l nth-[n+3]:border-t sm:p-5 lg:border-l lg:first:border-l-0 lg:nth-[n+3]:border-t-0">
            <dt className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
              <Icon className="size-4 shrink-0 text-primary max-[420px]:hidden" aria-hidden="true" />{name}
            </dt>
            <dd className="text-[clamp(1.55rem,4vw,2.35rem)] leading-tight font-bold tracking-tight tabular-nums">{value}</dd>
            <dd className="text-xs leading-5 text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
      {chapters.length ? <>
        <ViewsChart report={report} />
        <Rankings report={report} />
        <ReadingBreakdown chapters={chapters} />
        <details className="rounded-xl border p-4 text-sm sm:p-5">
          <summary className="cursor-pointer font-semibold">Comment ces chiffres sont-ils calculés ?</summary>
          <div className="mt-3 space-y-2 leading-relaxed text-muted-foreground">
            <p>Les chiffres couvrent vos chapitres en ligne. Une seule vue est comptée par navigateur et par chapitre sur 24 h. Les nouveaux abonnés sont les personnes qui ont suivi votre profil pendant la période et qui le suivent toujours. Les journées sont en UTC et la journée en cours est partielle.</p>
            <p>Une lecture est complète lorsque le bas de la dernière image est affiché. Le passage à la suite mesure les ouvertures du chapitre suivant après une fin de lecture, quand ce chapitre était disponible. Ces deux taux incluent les visiteurs et les membres.</p>
            <p>Le suivi dure 24 h à partir de l’ouverture et reste rattaché à la date de départ. Les lectures récentes peuvent donc encore évoluer. Les jours sans historique sont exclus.</p>
          </div>
        </details>
      </> : <ComicEmpty icon={BookOpen} title="Aucun chapitre en ligne"
        detail="Les statistiques de lecture apparaîtront ici dès que vos premiers chapitres seront publics."
        action={<Link to="/mes-creations" search={{}} className={buttonVariants({ variant: "outline" })}>Voir mes projets</Link>} />}
    </>
  );
}
