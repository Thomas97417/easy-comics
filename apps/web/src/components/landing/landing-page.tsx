import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, CircleCheck } from "lucide-react";
import { BrandLink } from "@/components/header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ComicPreview } from "./comic-preview";
import { LandingFeatures } from "./landing-features";
import "./landing.css";

const contentWidth = "mx-auto w-full max-w-[80rem] px-5 sm:px-8 lg:px-10";

function AtelierLink() {
  return (
    <Link
      to="/atelier"
      className={cn(
        buttonVariants(),
        "h-12 gap-2.5 rounded-lg px-4 text-sm font-bold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:h-[3.25rem] sm:px-5",
      )}
    >
      Ouvrir l’atelier <ArrowRight aria-hidden="true" />
    </Link>
  );
}

export function LandingPage() {
  return (
    <div className="flex-1">
      <main>
        <section className={cn(contentWidth, "grid items-center gap-9 py-10 sm:gap-12 sm:py-14 lg:grid-cols-[0.94fr_1.06fr] xl:gap-[4.25rem]")}>
          <div>
            <h1 className="landing-display landing-title">
              Vos images.<br />
              <span className="text-primary">Votre BD.</span>
            </h1>
            <p className="mt-5 max-w-[27rem] text-base leading-[1.7] text-muted-foreground sm:mt-6 sm:text-[1.0625rem]">
              Assemblez vos images, composez vos cases et donnez la parole à vos personnages. Votre bande dessinée prend forme dans le navigateur.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-8">
              <AtelierLink />
              <a href="#fonctionnalites" className="landing-anchor inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold">
                Découvrir les outils <ArrowDown className="size-3.5" aria-hidden="true" />
              </a>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs leading-5 text-muted-foreground sm:mt-4">
              <CircleCheck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              Sans compte · Sauvegarde sur cet appareil
            </p>
          </div>
          <ComicPreview />
        </section>

        <section id="fonctionnalites" aria-labelledby="features-title" className="border-y bg-muted/50">
          <div className={cn(contentWidth, "py-12 sm:py-16")}>
            <h2 id="features-title" className="landing-display landing-section-title text-balance">
              De vos images à votre planche.
            </h2>
            <LandingFeatures />
          </div>
        </section>

        <section id="premiers-pas" aria-labelledby="start-title" className={cn(contentWidth, "py-12 sm:py-16")}>
          <div className="landing-start isolate flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[1.5rem] px-6 py-9 sm:px-10 sm:py-12 lg:flex-row lg:items-center">
            <div className="max-w-[44rem]">
              <h2 id="start-title" className="landing-display landing-section-title text-balance">
                À vous de raconter la suite.
              </h2>
              <p className="mt-3 max-w-[34rem] text-sm leading-6 text-[#ede5fa] sm:text-base">
                Dans le menu du projet, choisissez « Nouveau projet » pour partir d’une page blanche ou ouvrez la planche d’exemple.
              </p>
            </div>
            <AtelierLink />
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className={cn(contentWidth, "flex min-h-[5rem] flex-wrap items-center justify-between gap-4 py-4")}>
          <BrandLink />
          <a href="#fonctionnalites" className="landing-anchor text-sm font-medium text-muted-foreground">Fonctionnalités</a>
        </div>
      </footer>
    </div>
  );
}
