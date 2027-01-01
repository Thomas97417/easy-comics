import { Suspense } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, PanelsTopLeft, PencilLine, Smartphone } from "lucide-react";
import { WebtoonShelf } from "@/components/comics/webtoon-shelf";
import { comicWidth } from "@/components/comics/comic-layout";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ContinueReading } from "./continue-reading";
import { LandingFeatures } from "./landing-features";
import { ReadingPicks } from "./reading-picks";
import { RecentCreations } from "./recent-creations";
import "./landing.css";

const projectFormats = [
  { label: "Planches", detail: "Page par page", icon: PanelsTopLeft, webtoon: false },
  { label: "Webtoon", detail: "Défilement vertical", icon: Smartphone, webtoon: true },
];

function CreateProjectMenu() {
  const navigate = useNavigate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={
        <Button type="button" variant="brand" className="mt-6 h-12 gap-2 rounded-md px-5 text-sm font-semibold lg:mt-8 lg:h-[3.25rem] lg:gap-2.5 lg:px-6 lg:text-[15px]" />
      }>
        <PencilLine aria-hidden="true" className="size-[1.2em]" />
        Créer un projet
        <ChevronDown aria-hidden="true" className="ml-1 size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label="Format du projet" sideOffset={8} className="rounded-xl border p-1.5">
        {projectFormats.map(({ label, detail, icon: Icon, webtoon }) => (
          <DropdownMenuItem
            key={label}
            className="cursor-pointer gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold data-highlighted:bg-accent data-highlighted:text-accent-foreground"
            onClick={() => void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID(), webtoon: webtoon || undefined } })}
          >
            <Icon aria-hidden="true" className="size-5" />
            <span>
              {label}
              <span className="block text-xs font-normal text-muted-foreground">{detail}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LandingPage() {
  return (
    <main>
      <section className="landing-hero print-panel" aria-labelledby="landing-title">
        <div className={comicWidth}>
          <div className="hero-copy">
            <p className="hero-kicker">BD <span>/</span> Manga <span>/</span> Comics <span>/</span> Webtoon</p>
            <h1 id="landing-title" className="hero-title comic-type print-title">
              Créez vos BD,<br />
              case par case<span className="text-brand">.</span>
            </h1>
            <p className="hero-description">
              Composez vos planches et vos webtoons, ajoutez des bulles et exportez vos créations, même sans compte.
            </p>
            <CreateProjectMenu />
          </div>
        </div>
        <div className="hero-art" aria-hidden="true" />
      </section>
      <RecentCreations />
      <ContinueReading />
      <Suspense fallback={null}><WebtoonShelf className={comicWidth + " py-8 sm:py-11"} /></Suspense>
      <LandingFeatures />
      <ReadingPicks />
    </main>
  );
}
