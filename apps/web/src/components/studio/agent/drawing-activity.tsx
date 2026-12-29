import { Check, CircleAlert, LoaderCircle, PencilLine } from "lucide-react";
import { isImageCommand } from "@my-better-t-app/backend/agent/commands";
import { pendingRetouch } from "@my-better-t-app/backend/agent/retouch";
import { casePosition, type StoryboardPage } from "@/lib/comic/agent/storyboard";
import { cn } from "@/lib/utils";
import { Elapsed } from "./operation-line";
import type { Turn } from "./types";

type Props = { turn: Turn; sheets: StoryboardPage[]; targets: Map<number, string> };

function PageProgress({ page, image, failed }: { page: StoryboardPage; image: number; failed: boolean }) {
  const { size, sections } = page;
  const active = sections.some(section => section.steps.some(step => step.illustration === image));
  if (!size || !sections.some(s => s.bounds && s.steps.some(step => step.illustration))) return null;
  const ratio = size.width / size.height;
  return (
    <div className="flex w-20 flex-col items-center gap-1">
      <div className="relative overflow-hidden rounded-sm border bg-background"
        style={{ aspectRatio: ratio, width: Math.min(76, 96 * ratio) }}>
        {sections.map(({ bounds, steps, number }, i) => {
          if (!bounds) return null;
          const drawings = steps.flatMap(step => step.illustration ?? []);
          const current = drawings.includes(image);
          const done = drawings.length > 0 && drawings.every(n => n < image);
          const Icon = failed ? CircleAlert : LoaderCircle;
          return (
            <span key={i} style={casePosition(bounds, size)}
              className={cn("absolute grid place-items-center overflow-hidden rounded-xs border border-background bg-muted text-[10px]",
                done && "bg-border text-foreground", current && "z-10 bg-accent text-primary ring-1 ring-primary ring-inset",
                current && failed && "bg-destructive/10 text-destructive ring-destructive")}>
              {current ? <Icon className={cn("size-3", !failed && "motion-safe:animate-spin")} />
                : done ? <Check className="size-3" /> : number}
            </span>
          );
        })}
      </div>
      <span className={cn("w-full truncate text-center text-[11px]", active && "font-medium text-foreground")}>{page.name}</span>
    </div>
  );
}

export function DrawingActivity({ turn, sheets, targets }: Props) {
  const retouch = pendingRetouch(turn);
  const image = retouch?.image ?? turn.outputs.length + 1;
  const target = targets.get(image);
  if (!target) return null;
  const failed = turn.status === "failed";
  const running = turn.operations?.find(op => op.tool === "illustration" && op.image === image && op.status === "running");
  const command = sheets.flatMap(page => page.sections).flatMap(section => section.steps)
    .find(step => step.illustration === image)?.command;
  const scene = retouch?.correction ?? (command && isImageCommand(command) ? command.scene : undefined);
  const Icon = failed ? CircleAlert : running ? LoaderCircle : PencilLine;
  return (
    <section aria-label="Suivi des illustrations" className="space-y-2 py-1 text-xs text-muted-foreground">
      <div className="flex items-center gap-2 font-medium text-foreground">
        <Icon aria-hidden className={cn("size-3.5 text-primary", running && "motion-safe:animate-spin", failed && "text-destructive")} />
        <span className="flex-1" role="status">
          {retouch ? "Correction du raccord" : `Illustration ${image} sur ${targets.size}`}
          {failed ? " · interrompue" : running ? "…" : " · en attente"}
        </span>
        {running && <Elapsed key={running.startedAt} startedAt={running.startedAt} />}
      </div>
      <p className="pl-5.5 leading-5">
        <span className="font-medium text-foreground">{target}</span>{scene && ` · ${scene}`}
      </p>
      {!retouch && targets.size > 1 && (
        <div aria-hidden className="flex flex-wrap items-end gap-2 pl-4">
          {sheets.map(page => <PageProgress key={page.id} page={page} image={image} failed={failed} />)}
        </div>
      )}
    </section>
  );
}
