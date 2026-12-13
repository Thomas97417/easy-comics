import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { comicButton } from "./comics/comic-layout";
import { buttonVariants } from "./ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-14 text-center">
      <div className="flex flex-col items-center gap-3">
        <span className="comic-type text-[8rem] text-brand select-none">404</span>
        <h1 className="text-2xl font-bold tracking-tight">Page introuvable</h1>
        <p className="text-sm text-muted-foreground">Cette adresse ne correspond à aucune page de Trame.</p>
      </div>
      <Link to="/" className={cn(buttonVariants({ variant: "secondary" }), comicButton)}>
        Retour à l’accueil
      </Link>
    </main>
  );
}
