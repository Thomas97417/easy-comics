import { useState } from "react";
import { useMutation } from "convex/react";
import { Check, ChevronDown, PencilLine } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { imageModels, providerNames, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { revisePlan } from "@my-better-t-app/backend/agent/validate";
import { Button } from "@/components/ui/button";
import { ConnectProvider } from "./connections";
import { StoryboardSteps } from "./storyboard-steps";
import type { OpenConnections, Turn } from "./types";

export function money(cost: number) {
  return Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(
    cost,
  );
}

export function Storyboard({
  draftKey,
  turn,
  plan,
  check,
  run,
  busy,
  connections,
  openConnections,
}: {
  draftKey: string;
  turn: Turn;
  plan: AgentPlan;
  check: (plan: AgentPlan) => void;
  run: (fn: () => Promise<unknown>) => void;
  busy: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
}) {
  const pending = turn.status === "approval";
  const [changes, setChanges] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const approve = useMutation(api.agent.turns.approve);
  const count = plan.commands.filter(isImageCommand).length;
  const pages = new Set(plan.commands.map((command) => command.pageId)).size;
  const pageLabel = pages + (pages === 1 ? " planche" : " planches");
  const pictures = count + (count === 1 ? " illustration" : " illustrations");
  const model = imageModels[turn.settings.imageModel as keyof typeof imageModels];
  const provider = model?.provider ?? "openrouter";
  const connected = connections[provider];

  return (
    <section className="overflow-hidden rounded-md border bg-card">
      <div className="flex items-start justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0 space-y-0.5">
          <h4 className="comic-type section-title text-base">
            {count ? "Découpage" : "Actions sur le projet"}
          </h4>
          <p className="text-[11px] leading-4 text-muted-foreground">
            {pageLabel}
            {count > 0 && " · " + pictures}
          </p>
        </div>
        {pending && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            className="-mr-1 cursor-pointer rounded-md px-1.5 text-primary"
            aria-pressed={editing}
            onClick={() => {
              setExpanded(true);
              setEditing(!editing);
            }}
          >
            {editing ? <Check aria-hidden="true" /> : <PencilLine aria-hidden="true" />}
            {editing ? "Terminer" : "Modifier"}
          </Button>
        )}
      </div>
      <details
        open={expanded}
        onToggle={(event) => {
          setExpanded(event.currentTarget.open);
          if (!event.currentTarget.open) setEditing(false);
        }}
        className="group border-t"
      >
        <summary className="flex min-h-8 cursor-pointer items-center justify-between gap-2 bg-muted/50 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          Détail des actions
          <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 group-open:rotate-180" />
        </summary>
        <StoryboardSteps
          draftKey={draftKey}
          commands={plan.commands}
          outputs={turn.outputs}
          editing={pending && editing}
          changes={changes}
          edit={(index, value) => setChanges((current) => ({ ...current, [index]: value }))}
        />
      </details>
      {pending && (
        <div className="space-y-2.5 border-t bg-muted/40 px-3 pt-2.5 pb-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap justify-between gap-x-2 text-[11px] leading-4">
              <span className="text-muted-foreground">Estimation</span>
              <span className="font-mono font-semibold tabular-nums">
                {turn.imagePrice !== undefined ? "≈ " + money(turn.imagePrice * count) : "Coût variable"}
              </span>
            </div>
            <p className="text-[11px] leading-4 text-muted-foreground">
              {model ? `${model.label} via ${providerNames[model.provider]}` : turn.settings.imageModel} · hors chat
            </p>
          </div>
          {!connected && (
            <ConnectProvider provider={provider} openConnections={openConnections}>
              Connecter le fournisseur d’illustrations
            </ConnectProvider>
          )}
          <Button
            variant="brand"
            disabled={busy || !connected}
            className="w-full rounded-md font-semibold disabled:shadow-none"
            onClick={() =>
              run(async () => {
                const edits = Object.entries(changes).map(([index, value]) => ({
                  index: Number(index),
                  value,
                }));
                check(revisePlan(plan, edits));
                await approve({ id: turn._id, changes: edits });
                setEditing(false);
                setExpanded(false);
              })
            }
          >
            Valider et générer {count} image{count === 1 ? "" : "s"}
          </Button>
        </div>
      )}
    </section>
  );
}
