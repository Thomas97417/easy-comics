import { useNavigate } from "@tanstack/react-router";
import { PencilLine } from "lucide-react";
import { comicWidth } from "@/components/comics/comic-layout";
import { Button } from "@/components/ui/button";
import { ContinueReading } from "./continue-reading";
import { LandingFeatures } from "./landing-features";
import { ReadingPicks } from "./reading-picks";
import "./landing.css";

const heroButton = "h-12 gap-2 rounded-md px-4 text-sm font-semibold max-[360px]:px-3 max-[360px]:text-[13px] lg:h-[3.25rem] lg:gap-2.5 lg:px-6 lg:text-[15px]";

export function LandingPage() {
  const navigate = useNavigate();

  return (
    <main>
      <section className="landing-hero print-panel" aria-labelledby="landing-title">
        <div className={comicWidth}>
          <div className="hero-copy">
            <p className="hero-kicker">BD <span>/</span> Manga <span>/</span> Comics</p>
            <h1 id="landing-title" className="hero-title comic-type print-title">
              Créez vos BD,<br />
              case par case<span className="text-brand">.</span>
            </h1>
            <p className="hero-description">
              Importez vos dessins, ajoutez des bulles et exportez vos planches en PDF, même sans compte.
            </p>
            <div className="mt-6 flex lg:mt-8">
              <Button
                type="button" variant="brand" className={heroButton}
                onClick={() => void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID() } })}
              >
                <PencilLine aria-hidden="true" className="size-[1.2em]" />
                Créer ma BD
              </Button>
            </div>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true" />
      </section>
      <ContinueReading />
      <LandingFeatures />
      <ReadingPicks />
    </main>
  );
}
