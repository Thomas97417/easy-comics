import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { importProject } from "@/lib/comic/project-import";
import type { StudioSearch } from "./project-tab";

export function ImportProject({ onOpen }: { onOpen: (search: StudioSearch) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input ref={input} hidden type="file" accept=".comic" aria-label="Fichier de projet .comic"
        onChange={async event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file || busy) return;
          setBusy(true);
          try {
            onOpen(await importProject(file));
            toast.success("Projet importé sur cet appareil.");
          } catch {
            toast.error("Import impossible", "Vérifiez le fichier .comic (80 Mio maximum) et l’espace disponible sur cet appareil.");
          } finally {
            setBusy(false);
          }
        }} />
      <Button size="sm" variant="outline" type="button" className="rounded-md" disabled={busy}
        onClick={() => input.current?.click()}>
        <FileUp /> {busy ? "Import…" : "Importer .comic"}
      </Button>
    </>
  );
}
