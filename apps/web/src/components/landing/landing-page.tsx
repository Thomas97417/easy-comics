import { Link } from "@tanstack/react-router";
import { BookOpen, PencilLine } from "lucide-react";
import { comicWidth } from "@/components/comics/comic-layout";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LandingFeatures } from "./landing-features";
import { ReadingPicks } from "./reading-picks";
import "./landing.css";

const heroButton = "h-12 gap-2 rounded-md px-4 text-sm font-semibold max-[360px]:px-3 max-[360px]:text-[13px] lg:h-[3.25rem] lg:gap-2.5 lg:px-6 lg:text-[15px]";

export function LandingPage() {
  return (
    <main>
      <section className="landing-hero print-panel" aria-labelledby="landing-title">
        <div className={comicWidth}>
          <div className="hero-copy">
            <p className="hero-kicker">BD <span>/</span> Manga <span>/</span> Comics</p>
            <h1 id="landing-title" className="hero-title comic-type print-title">
              Vos histoires,<br />
              case par case<span className="text-brand">.</span>
            </h1>
            <p className="hero-description">
              Créez vos planches dans l’atelier en ligne, partagez vos histoires et découvrez celles de la communauté.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 lg:mt-8 lg:gap-4">
              <Link to="/atelier" className={cn(buttonVariants({ variant: "brand" }), heroButton)}>
                <PencilLine aria-hidden="true" className="size-[1.2em]" />
                Créer ma BD
              </Link>
              <Link to="/decouvrir" className={cn(buttonVariants({ variant: "outline" }), heroButton, "border-foreground dark:border-foreground")}>
                <BookOpen aria-hidden="true" className="size-[1.2em]" />
                Lire des BD
              </Link>
            </div>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <svg className="hero-bubble" viewBox="0 0 210 140" fill="white">
            <path
              d="M136 97C149 115 174 125 202 130Q166 113 160 81C193 38 148 2 88 6C38 8 1 32 5 66C9 105 78 120 136 97Z"
              stroke="currentColor" strokeLinejoin="round" strokeWidth="2.5"
            />
            <text fill="currentColor" x="88" y="71" textAnchor="middle" transform="rotate(-6 88 57)">ET SI…</text>
          </svg>
        </div>
      </section>
      <ReadingPicks />
      <LandingFeatures />
    </main>
  );
}
