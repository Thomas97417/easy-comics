import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, ArrowUpRight, CircleCheck, PanelsTopLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import UserMenu from "@/components/user-menu";
import { cn } from "@/lib/utils";
import { ComicPreview } from "./comic-preview";
import { LandingFeatures } from "./landing-features";
import "./landing.css";

const contentWidth = "mx-auto w-full max-w-[80rem] px-5 sm:px-8 lg:px-10";

function BrandLink() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 rounded-lg text-[15px] font-extrabold tracking-[-0.045em] focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
        <PanelsTopLeft className="size-[19px]" strokeWidth={2.2} aria-hidden="true" />
      </span>
      Easy Comics
    </Link>
  );
}

function AtelierLink({ inHeader = false }: { inHeader?: boolean }) {
  return (
    <Link
      to="/atelier"
      className={cn(
        buttonVariants({ variant: inHeader ? "outline" : "default" }),
        "gap-2.5 rounded-lg font-bold focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        inHeader
          ? "hidden h-10 border-foreground/20 px-3 min-[420px]:inline-flex sm:px-4"
          : "h-12 px-4 text-sm sm:h-[3.25rem] sm:px-5",
      )}
    >
      {inHeader ? "L’atelier" : "Ouvrir l’atelier"}
      {inHeader ? <ArrowUpRight aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
    </Link>
  );
}

export function LandingPage() {
  return (
    <div className="landing min-h-svh bg-background text-foreground">
      <header className="border-b">
        <nav
          aria-label="Navigation principale"
          className={cn(contentWidth, "grid h-[4.5rem] grid-cols-[1fr_auto] items-center gap-3 md:grid-cols-[1fr_auto_1fr] md:gap-4")}
        >
          <div><BrandLink /></div>
          <div className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
            <a href="#fonctionnalites" className="landing-anchor">Fonctionnalités</a>
            <a href="#premiers-pas" className="landing-anchor">Premiers pas</a>
          </div>
          <div className="flex items-center gap-2 justify-self-end">
            <AtelierLink inHeader />
            <UserMenu guest={
              <Link
                to="/sign-in"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-10 rounded-lg bg-primary/10 px-3 font-bold text-primary hover:bg-primary/15 hover:text-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4",
                )}
              >
                Se connecter
              </Link>
            } />
          </div>
        </nav>
      </header>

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

        <section id="fonctionnalites" aria-labelledby="features-title" className="border-y bg-[#f7f2fc]">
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
