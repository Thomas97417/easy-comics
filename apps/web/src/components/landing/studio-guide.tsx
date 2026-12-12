import { BookOpen } from "lucide-react";
import { ComicDialogContent } from "@/components/comics/comic-dialog";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";

const steps = [
  {
    title: "Commencez une planche",
    description: "Cliquez sur « Créer ma BD » pour partir d’une page vierge. Pour essayer l’exemple, modifiez la réplique et choisissez « Continuer dans l’atelier ».",
  },
  {
    title: "Composez vos cases",
    description: "Glissez vos dessins sur la page, ajustez leur cadrage et ajoutez des bulles. Le brouillon s’enregistre sur cet appareil. Gardez son lien pour le retrouver.",
  },
  {
    title: "Exportez ou publiez",
    description: "Exportez votre BD en image ou en PDF sans compte. Pour la publier sur Trame, connectez-vous, enregistrez le projet et choisissez « Publier » dans Mes créations.",
  },
];

export function StudioGuide() {
  return (
    <Dialog>
      <DialogTrigger
        aria-label="Guide de l’atelier"
        className="flex min-h-11 shrink-0 items-center gap-2 text-xs font-semibold hover:text-primary sm:text-sm"
      >
        <BookOpen className="size-[18px]" aria-hidden="true" />
        <span>Guide<span className="hidden sm:inline"> de l’atelier</span></span>
      </DialogTrigger>
      <ComicDialogContent title="Guide de l’atelier" className="sm:max-w-lg">
        <ol className="divide-y px-5 sm:px-6">
          {steps.map(({ title, description }, index) => (
            <li key={title} className="flex gap-4 py-5">
              <span className="comic-type text-3xl text-primary" aria-hidden="true">0{index + 1}</span>
              <div>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </ComicDialogContent>
    </Dialog>
  );
}
