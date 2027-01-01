import { Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { PencilLine } from "lucide-react";
import { WebtoonShelf } from "@/components/comics/webtoon-shelf";
import { comicWidth } from "@/components/comics/comic-layout";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ContinueReading } from "./continue-reading";
import { LandingFeatures } from "./landing-features";
import { ReadingPicks } from "./reading-picks";
import { RecentCreations } from "./recent-creations";
import "./landing.css";

export function CreateProjectButton() {
  return (
    <Link to="/atelier" search={{ nouveau: true }} className={cn(buttonVariants({ variant: "brand" }),
      "mt-6 h-12 gap-2 rounded-md px-5 text-sm font-semibold lg:mt-8 lg:h-[3.25rem] lg:gap-2.5 lg:px-6 lg:text-[15px]")}>
      <PencilLine aria-hidden="true" className="size-[1.2em]" />
      Créer un projet
    </Link>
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
            <CreateProjectButton />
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
