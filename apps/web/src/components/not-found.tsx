import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <div className="flex flex-col items-center gap-2">
        <span className="text-muted-foreground text-[10rem] leading-none font-bold tracking-tighter select-none">
          404
        </span>
        <h1 className="text-foreground text-xl font-semibold">
          Page introuvable
        </h1>
        <p className="text-muted-foreground max-w-sm text-sm">
          Cette adresse ne correspond à aucune page d’Easy Comics.
        </p>
      </div>
      <Link to="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "rounded-lg")}>
        Retour à l’accueil
      </Link>
    </main>
  );
}
