import { useState } from "react";
import { useAction } from "convex/react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

export function OpenRouterConnect({
  className,
  variant = "secondary",
}: {
  className?: string;
  variant?: "brand" | "outline" | "secondary";
}) {
  const begin = useAction(api.agent.oauth.begin);
  const [busy, setBusy] = useState(false);
  async function connect() {
    const popup = window.open("about:blank", "_blank", "popup,width=600,height=740");
    if (!popup) {
      toast.error("Autorisez les fenêtres contextuelles pour connecter OpenRouter.");
      return;
    }
    popup.opener = null;
    setBusy(true);
    try {
      const url = await begin({});
      popup.location.replace(url);
    } catch (error) {
      popup.close();
      toast.error(comicActionMessage(error, "Impossible de joindre OpenRouter."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      variant={variant}
      className={cn("h-9 rounded-md font-semibold disabled:shadow-none", className)}
      aria-busy={busy}
      disabled={busy}
      onClick={connect}
    >
      {busy ? (
        <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
      ) : (
        <ExternalLink aria-hidden="true" />
      )}
      {busy ? "Ouverture d’OpenRouter…" : "Connecter OpenRouter"}
    </Button>
  );
}
