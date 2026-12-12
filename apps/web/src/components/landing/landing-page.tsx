import { Link } from "@tanstack/react-router";
import { BookOpen, PencilLine } from "lucide-react";
import { comicWidth } from "@/components/comics/comic-layout";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LandingFeatures } from "./landing-features";
import { ReadingPicks } from "./reading-picks";
import "./landing.css";

const heroButton = cn(buttonVariants(), "ink-button h-12 gap-2 px-4 text-sm max-[355px]:px-2.5 max-[355px]:text-[13px] lg:h-[3.25rem] lg:gap-2.5 lg:px-6 lg:text-base");

export function LandingPage() {
  return (
    <main>
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className={cn(comicWidth, "relative")}>
          <div className="hero-copy">
            <h1 id="landing-title" className="hero-title comic-type">
              Créez vos BD,<br />
              <span className="comic-outline">partagez-les&nbsp;!</span>
              <svg aria-hidden="true" viewBox="0 0 46 56" fill="currentColor">
                <path d="M1 22 17 0l8 6L1 22Zm6 8 35-12 3 10-38 2Zm0 8 29 7-5 10L7 38Z" />
              </svg>
            </h1>
            <p className="mt-5 max-w-[28em] text-[0.975rem] leading-[1.55] font-medium sm:text-[1.0625rem] xl:text-lg">
              Transformez vos images en BD dans l’atelier en ligne. Ajoutez vos bulles, publiez vos histoires et découvrez celles de la communauté.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 sm:mt-7 sm:gap-4">
              <Link to="/atelier" className={cn(heroButton, "bg-(--site-red) text-white [a]:hover:bg-[#c21f1d]")}>
                <PencilLine aria-hidden="true" className="size-[1.2em]" strokeWidth={2.5} />
                Créer ma BD
              </Link>
              <Link to="/decouvrir" className={cn(heroButton, "bg-white text-(--site-ink) [a]:hover:bg-[#fff8e6]")}>
                <BookOpen aria-hidden="true" className="size-[1.2em]" strokeWidth={2.5} />
                Lire des BD
              </Link>
            </div>
          </div>
        </div>
        <div className="hero-art">
          <img src="/comic/hero.webp" alt="" width={1536} height={1024} fetchPriority="high" />
        </div>
      </section>
      <ReadingPicks />
      <LandingFeatures />
    </main>
  );
}
