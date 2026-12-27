import { Link } from "@tanstack/react-router";
import { BookOpen, BookOpenCheck, Eye, MoveRight, UserRoundPlus } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { buttonVariants } from "@/components/ui/button";
import { rate, type CreatorReport } from "@/lib/comic/creator-dashboard";
import { fullNumber } from "@/lib/format-count";
import { ComicEmpty, ComicLoading } from "../comic-layout";
import { ReadingBreakdown } from "./reading-breakdown";
import { Rankings } from "./rankings";
import { ViewsChart } from "./views-chart";

export default function Report({ report }: { report?: CreatorReport }) {
  if (!report) return <ComicLoading label="Chargement des statistiques…" />;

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
    <div className="min-w-0 space-y-5 sm:space-y-7">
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
    </div>
  );
}
