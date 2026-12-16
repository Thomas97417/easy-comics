import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { Button, buttonVariants } from "./ui/button";
import { comicButton } from "./comics/comic-layout";
import { cn } from "@/lib/utils";

export default function ErrorBoundary({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-12 text-center in-[.studio-theme]:min-h-dvh">
      <h1 className="comic-type text-4xl sm:text-6xl">Chargement impossible<span className="text-brand">.</span></h1>
      <p className="text-muted-foreground">Une erreur est survenue. Veuillez réessayer.</p>
      {import.meta.env.DEV && error instanceof Error && (
        <pre className="max-h-[40dvh] min-h-24 w-full max-w-lg overflow-y-auto rounded-md border bg-muted/50 p-4 text-left text-xs leading-5 wrap-anywhere whitespace-pre-wrap text-destructive">
          {error.message}
        </pre>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Button
          variant="secondary" className={comicButton}
          onClick={() => {
            reset();
            router.invalidate();
          }}
        >
          Réessayer
        </Button>
        <Link to="/" className={cn(buttonVariants({ variant: "outline" }), comicButton)}>Retour à l’accueil</Link>
      </div>
    </main>
  );
}
