import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { Check, LayoutGrid, Maximize2, PencilLine, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { imageModels, providerNames, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { revisePlan } from "@my-better-t-app/backend/agent/validate";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import type { ComicPage } from "@/lib/comic/model";
import { IconButton } from "../studio-controls";
import { ConnectProvider } from "./connections";
import { StoryboardPageView } from "./storyboard-page";
import type { OpenConnections, Turn } from "./types";

export function money(cost: number) {
  return Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(cost);
}

type Props = {
  draftKey: string;
  pages: ComicPage[];
  turn: Turn;
  plan: AgentPlan;
  check: (plan: AgentPlan) => void;
  run: (fn: () => Promise<unknown>) => void;
  busy: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
};

function Approval({ turn, count, busy, connections, openConnections, confirm, invalid }: Pick<Props,
  "turn" | "busy" | "connections" | "openConnections"
> & { count: number; confirm: () => void; invalid: boolean }) {
  const model = imageModels[turn.settings.imageModel as keyof typeof imageModels];
  const provider = model?.provider ?? "openrouter";
  const connected = connections[provider];
  return (
    <div className="@container shrink-0 border-t bg-muted/40">
      <div className="flex flex-col gap-3 px-3 py-3 @lg:flex-row @lg:items-center @lg:justify-between @lg:px-6 @lg:py-4">
        <div className="space-y-1">
          <div className="flex flex-wrap justify-between gap-x-2 text-xs @lg:justify-start">
            <span>Estimation</span>
            <span className="font-mono font-semibold tabular-nums">
              {turn.imagePrice !== undefined ? "≈ " + money(turn.imagePrice * count) : "Coût variable"}
            </span>
          </div>
          <p className="text-[11px] leading-4 text-muted-foreground">
            {model ? `${model.label} via ${providerNames[model.provider]}` : turn.settings.imageModel} · hors chat
          </p>
          {!connected && (
            <ConnectProvider provider={provider} openConnections={openConnections}>
              Connecter le fournisseur d’illustrations
            </ConnectProvider>
          )}
          {invalid && <p role="alert" className="text-xs text-destructive">Complétez les champs vides avant de valider.</p>}
        </div>
        <Button
          variant="brand"
          disabled={busy || !connected || invalid}
          className="rounded-md font-semibold disabled:shadow-none @lg:h-9 @lg:px-4"
          onClick={confirm}
        >
          Valider et générer {count} image{count === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}

export function Storyboard({ draftKey, pages, turn, plan, check, run, busy, connections, openConnections }: Props) {
  const pending = turn.status === "approval";
  const [changes, setChanges] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const approve = useMutation(api.agent.turns.approve);
  const sheets = useMemo(() => organizeStoryboard(plan.commands, pages), [plan.commands, pages]);
  const page = sheets[selected] ?? sheets[0];
  const count = plan.commands.filter(isImageCommand).length;
  const cases = sheets.reduce((sum, sheet) => sum + sheet.sections.filter((section) => section.number).length, 0);
  const storyboard = count > 0 || cases > 0;
  const title = storyboard ? "Découpage" : "Actions sur le projet";
  const summary = [
    sheets.length + (sheets.length === 1 ? " planche" : " planches"),
    cases && cases + (cases === 1 ? " case" : " cases"),
    count && count + (count === 1 ? " illustration" : " illustrations"),
  ].filter(Boolean).join(" · ");

  function close() {
    setOpen(false);
    setEditing(false);
  }

  function confirm() {
    run(async () => {
      const edits = Object.entries(changes).map(([index, value]) => ({ index: Number(index), value }));
      check(revisePlan(plan, edits));
      await approve({ id: turn._id, changes: edits });
      close();
      setChanges({});
    });
  }

  const approval = pending && (
    <Approval
      turn={turn}
      count={count}
      busy={busy}
      invalid={Object.values(changes).some((value) => !value.trim())}
      connections={connections}
      openConnections={(provider) => { close(); openConnections(provider); }}
      confirm={confirm}
    />
  );
  return (
    <Dialog open={open} onOpenChange={(next) => next ? setOpen(true) : close()}>
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-2 px-3 py-3">
          <div className="min-w-0 flex-1">
            <h4 className="comic-type section-title text-base">{title}</h4>
            <p className="text-[11px] leading-4 text-muted-foreground">{summary}</p>
          </div>
          {pending && (
            <Button
              variant="ghost" size="sm" disabled={busy}
              className="-mr-1 rounded-md px-1.5 text-primary"
              onClick={() => { setOpen(true); setEditing(true); }}
            >
              <PencilLine aria-hidden="true" /> Modifier
            </Button>
          )}
        </div>
        <DialogTrigger
          render={<Button variant="outline" type="button" />}
          className="mx-3 mb-3 w-[calc(100%-1.5rem)] justify-between rounded-md"
        >
          {storyboard ? "Ouvrir le découpage" : "Voir les actions"}
          <Maximize2 aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </DialogTrigger>
        {approval}
      </section>

      <DialogContent
        showCloseButton={false}
        className="flex h-[min(94dvh,52rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-xl border p-0 shadow-xl ring-0 sm:h-[min(90dvh,52rem)] sm:max-w-[min(64rem,94vw)]"
      >
        <header className="flex shrink-0 items-center gap-2 border-b py-3 pr-2 pl-4 sm:gap-3 sm:px-6 sm:py-4">
          <div className="hidden size-10 place-items-center rounded-lg bg-accent text-accent-foreground sm:grid">
            <LayoutGrid aria-hidden="true" className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <DialogTitle className="comic-type text-lg">{title}</DialogTitle>
            <DialogDescription className="mt-1 text-[11px] text-pretty sm:text-xs">{summary}</DialogDescription>
          </div>
          {pending && (
            <Button
              variant="outline" size="sm" className="rounded-md" disabled={busy}
              aria-pressed={editing} onClick={() => setEditing(!editing)}
            >
              {editing ? <Check aria-hidden="true" /> : <PencilLine aria-hidden="true" />}
              {editing ? "Terminer" : "Modifier"}
            </Button>
          )}
          <DialogClose render={<IconButton label="Fermer" />}>
            <X aria-hidden="true" />
          </DialogClose>
        </header>
        {sheets.length > 1 && (
          <nav aria-label="Planches du découpage" className="flex shrink-0 gap-4 overflow-x-auto border-b px-4 sm:px-6">
            {sheets.map((sheet, index) => (
              <button
                type="button" key={sheet.id}
                aria-pressed={page === sheet}
                className="max-w-48 shrink-0 truncate border-b-2 border-transparent py-2.5 font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-foreground"
                onClick={() => setSelected(index)}
              >
                {sheet.nameIndex === undefined ? sheet.name : changes[sheet.nameIndex]?.trim() || sheet.name}
              </button>
            ))}
          </nav>
        )}
        <StoryboardPageView
          key={page.id}
          page={page}
          draftKey={draftKey}
          outputs={turn.outputs}
          editing={pending && editing}
          changes={pending ? changes : {}}
          edit={(index, value) => setChanges((current) => ({ ...current, [index]: value }))}
        />
        {approval}
      </DialogContent>
    </Dialog>
  );
}
