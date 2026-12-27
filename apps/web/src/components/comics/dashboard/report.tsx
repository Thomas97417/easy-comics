import { Link } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { CreatorReport } from "@/lib/comic/creator-dashboard";
import { ComicEmpty } from "../comic-layout";
import { ReadingBreakdown } from "./reading-breakdown";
import { Rankings } from "./rankings";
import { ReportSkeleton } from "./report-skeleton";
import { ReportSummary } from "./report-summary";
import { ViewsChart } from "./views-chart";

export default function Report({ report }: { report?: CreatorReport }) {
  if (!report) return <ReportSkeleton />;

  const { chapters } = report;
  return (
    <div className="min-w-0 space-y-5 sm:space-y-7">
      <ReportSummary report={report} />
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
    </div>
  );
}
