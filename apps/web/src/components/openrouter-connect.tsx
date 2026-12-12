import { useState } from "react";
import { useAction } from "convex/react";
import { ExternalLink, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { comicActionMessage } from "@/lib/comic/cloud";
import { Button } from "./ui/button";

export function OpenRouterConnect() {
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
    <Button className="h-9 cursor-pointer rounded-lg" disabled={busy} onClick={connect}>
      {busy ? <LoaderCircle className="animate-spin" /> : <ExternalLink />} Connecter OpenRouter
    </Button>
  );
}
