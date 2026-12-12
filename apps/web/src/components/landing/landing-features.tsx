import { ArrowUpRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { comicWidth } from "@/components/comics/comic-layout";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const steps = [
  {
    title: "Importez vos images",
    description: "Ouvrez l’atelier sans compte. Dans le menu du projet, choisissez « Nouveau projet », puis glissez vos dessins ou vos photos sur la page.",
  },
  {
    title: "Composez vos planches",
    description: "Cadrez vos images, organisez vos cases et ajoutez des bulles. Votre brouillon s’enregistre automatiquement sur cet appareil.",
  },
  {
    title: "Publiez votre histoire",
    description: "Exportez votre BD en image ou en PDF. Pour la partager ici, connectez-vous, enregistrez le projet et cliquez sur « Publier » dans Mes créations.",
  },
];

export function LandingFeatures() {
  return (
    <section id="fonctionnalites" aria-labelledby="features-title" className="border-t bg-muted/50">
      <div className={cn(comicWidth, "grid gap-y-7 py-10 md:grid-cols-[1fr_auto] md:items-center md:gap-y-10 md:py-16")}>
        <h2 id="features-title" className="comic-type section-title text-3xl sm:text-[2.4rem]">Comment ça marche&nbsp;?</h2>
        <ol className="grid gap-7 md:col-span-2 md:grid-cols-3 md:gap-10">
          {steps.map(({ title, description }, index) => (
            <li key={title} className="border-t border-foreground/30 pt-5">
              <span aria-hidden="true" className="comic-type text-4xl text-brand sm:text-5xl">0{index + 1}</span>
              <h3 className="mt-3 text-lg font-bold tracking-tight sm:text-xl">{title}</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
            </li>
          ))}
        </ol>
        <Link to="/atelier" className={cn(buttonVariants({ variant: "secondary" }), "h-11 w-fit gap-3 rounded-md px-5 text-sm font-semibold md:col-start-2 md:row-start-1")}>
          Ouvrir l’atelier <ArrowUpRight className="size-[18px]" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
