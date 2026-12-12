import { ArrowRight, Images, MessagesSquare, Send } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { comicWidth } from "@/components/comics/comic-layout";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const steps = [
  {
    title: "Importez vos images",
    description: "Ouvrez l’atelier sans compte. Dans le menu du projet, choisissez « Nouveau projet », puis glissez vos dessins ou vos photos sur la page.",
    Icon: Images,
    color: "[--panel-color:var(--site-yellow)]",
  },
  {
    title: "Composez vos planches",
    description: "Cadrez vos images, organisez vos cases et ajoutez des bulles. Votre brouillon s’enregistre automatiquement sur cet appareil.",
    Icon: MessagesSquare,
    color: "[--panel-color:var(--site-blue)]",
  },
  {
    title: "Publiez votre histoire",
    description: "Exportez votre BD en image ou en PDF. Pour la partager ici, connectez-vous, enregistrez le projet et cliquez sur « Publier » dans Mes créations.",
    Icon: Send,
    color: "[--panel-color:var(--site-coral)]",
  },
];

export function LandingFeatures() {
  return (
    <section id="fonctionnalites" aria-labelledby="features-title" className="border-t-[3px] border-(--site-ink) bg-muted/60">
      <div className={cn(comicWidth, "flex flex-col items-center gap-7 py-10 sm:gap-9 sm:py-14")}>
        <h2 id="features-title" className="comic-type text-4xl sm:text-5xl">Comment ça marche&nbsp;?</h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {steps.map(({ title, description, Icon, color }, index) => (
            <li key={title} className="overflow-hidden rounded-lg border-2 border-(--site-ink) bg-card shadow-[4px_4px_var(--site-shadow)]">
              <div aria-hidden="true" className={cn("steps-panel flex h-20 items-center justify-between border-b-2 border-(--site-ink) px-5", color)}>
                <span className="comic-type -rotate-3 text-5xl">0{index + 1}</span>
                <Icon className="size-12 rotate-6 fill-white" />
              </div>
              <div className="p-5">
                <h3 className="comic-type text-2xl sm:text-[1.75rem]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link to="/atelier" className={cn(buttonVariants(), "ink-button h-12 gap-3 bg-(--site-red) px-5 text-base text-white [a]:hover:bg-[#c21f1d]")}>
          Ouvrir l’atelier <ArrowRight className="size-5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
