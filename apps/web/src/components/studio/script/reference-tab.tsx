import { Link, useLocation } from "@tanstack/react-router";
import { BookOpen, LoaderCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useDraftValue } from "@/hooks/use-draft-value";
import { References } from "../agent/references";
import { useStudioAgent } from "../agent/studio-agent";
import { useStory } from "./story-studio";

export function ReferenceTab() {
  const { references } = useStory();
  const preview = useDraftValue(references);
  const { isAuthenticated, isLoading } = useStudioAgent();
  const retour = useLocation({ select: location => location.href });
  if (!isLoading && !isAuthenticated) return (
    <div className="m-auto grid max-w-sm justify-items-center gap-3 p-5 text-center">
      <BookOpen className="size-7 text-primary" />
      <h3 className="text-base font-semibold">Références IA</h3>
      <p className="text-sm text-pretty text-muted-foreground">
        Connectez-vous pour choisir les extraits, les pages et les fiches à joindre à vos messages.
        Vous pouvez continuer à écrire votre trame sans compte.
      </p>
      <Link to="/sign-in" search={{ retour }} className={buttonVariants({ className: "rounded-md" })}>Se connecter à Trame</Link>
    </div>
  );
  if (!preview) return (
    <p role="status" className="m-auto flex items-center gap-2 text-muted-foreground">
      <LoaderCircle className="size-4 motion-safe:animate-spin" /> Chargement des références…
    </p>
  );
  return <References key={preview.series?.id ?? preview.draftKey} preview={preview} />;
}
