import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { ArrowRight, Check, LayoutGrid, Maximize2, MessageSquareText, PencilLine, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import type { ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { reviewPlan } from "@my-better-t-app/backend/agent/review";
import { revisePlan } from "@my-better-t-app/backend/agent/validate";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { uploadRetouches } from "@/lib/comic/agent/files";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";
import { layerLocations } from "@/lib/comic/layer-stack";
import type { ComicPage } from "@/lib/comic/model";
import { IconButton } from "../studio-controls";
import { Approval } from "./storyboard-approval";
import { ReviewBar, ReviewFooter } from "./storyboard-review";
import type { useProposal } from "./use-proposal";
import { StoryboardPageView } from "./storyboard-page";
import type { StoryboardDraft } from "./use-storyboard-draft";
import type { OpenConnections, Turn } from "./types";

type Props = {
  draftKey: string;
  pages: ComicPage[];
  turn: Turn;
  plan: AgentPlan;
  draft?: StoryboardDraft;
  proposal?: ReturnType<typeof useProposal>;
  check: (plan: AgentPlan) => void;
  run: (fn: () => Promise<unknown>) => void;
  busy: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
};

export function Storyboard({ draftKey, pages, turn, plan, draft, proposal, check, run, busy, connections, openConnections }: Props) {
  const changes = draft?.changes ?? {};
  const editable = turn.status === "approval" && draft?.id === turn._id;
  const notes = draft?.notes.length ?? 0;
  const [imageModel, setImageModel] = useState(turn.settings.imageModel);
  const [editing, setEditing] = useState(false);
  const [localOpen, setLocalOpen] = useState(false);
  const review = proposal?.review ?? (turn.excluded?.length ? reviewPlan(plan, turn.storyboardSource, turn.excluded) : undefined);
  const setOpen = proposal?.review?.setOpen ?? setLocalOpen;
  const open = proposal?.review?.open ?? localOpen;
  const retained = review?.plan.commands ?? plan.commands;
  const edits = draft?.edits.filter(({ index }) => !review?.excluded.includes(String(index))) ?? [];
  const [selected, setSelected] = useState(0);
  const approve = useMutation(api.agent.turns.approve);
  const sheets = useMemo(
    () => organizeStoryboard(plan.commands, pages, turn.storyboardSource),
    [plan.commands, pages, turn.storyboardSource],
  );
  const page = sheets.find((sheet) => sheet.id === draft?.focus?.pageId) ?? sheets[selected] ?? sheets[0];
  const live = proposal?.review && (open || draft?.focus) ? pages.find((p) => p.id === page.id) : undefined;
  const originals = useMemo(() => new Map(layerLocations(live?.layers ?? []).flatMap(({ entry }) =>
    entry.kind === "image" ? [[entry.id, entry.source] as const] : [],
  )), [live]);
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
    if (draft?.focus) {
      setSelected(sheets.indexOf(page));
      draft.locate();
    }
    setOpen(false);
    setEditing(false);
  }

  function confirm() {
    if (!editable || !draft || notes) return;
    run(async () => {
      const excluded = review?.excluded ?? [];
      const selected = reviewPlan(revisePlan(plan, edits), turn.storyboardSource, excluded).plan;
      check(selected);
      const sources = await uploadRetouches(draftKey, pages, selected, turn.sourceIds);
      await approve({ id: turn._id, changes: edits, excluded, sources, imageModel });
      close();
    });
  }

  const annotationCount = <><CompactCount count={notes} /> {notes === 1 ? "annotation" : "annotations"}</>;
  const approval = editable && draft && !notes && retained.length > 0 && (
    <Approval
      turn={turn}
      imageModel={imageModel}
      setImageModel={setImageModel}
      count={retained.filter(isImageCommand).length}
      retouch={retained.some((c) => c.tool === "editImage")}
      busy={busy}
      invalid={edits.some(({ value }) => !value.trim())}
      connections={connections}
      openConnections={(provider) => { close(); openConnections(provider); }}
      confirm={confirm}
    />
  );
  return (
    <Dialog
      open={open || !!draft?.focus}
      onOpenChange={(next) => next ? setOpen(true) : close()}
      onOpenChangeComplete={(shown) => {
        if (shown) draft?.anchor.current?.scrollIntoView({ block: "center" });
      }}
    >
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-2 px-3 py-3">
          <div className="min-w-0 flex-1">
            <h4 className="comic-type section-title text-base">{title}</h4>
            <p className="text-[11px] leading-4 text-muted-foreground">{summary}</p>
            {review && <p className="mt-1 text-[11px] font-medium text-primary">
              Changements retenus · {review.count} / {review.keys.length}
            </p>}
          </div>
          {editable && (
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
          {storyboard ? "Ouvrir le découpage" : review ? "Examiner les changements" : "Voir les actions"}
          <Maximize2 aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </DialogTrigger>
        {notes > 0 && (
          <p className="flex items-center gap-1.5 border-t bg-accent/50 px-3 py-2 text-xs text-accent-foreground">
            <MessageSquareText aria-hidden="true" className="size-3.5" /> {annotationCount} dans le brouillon
          </p>
        )}
        {approval}
      </section>

      <DialogContent
        showCloseButton={false}
        initialFocus={draft?.focus ? draft.anchor : undefined}
        finalFocus={notes ? draft?.field : undefined}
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
          {editable && (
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
                onClick={() => {
                  setOpen(true);
                  draft?.locate();
                  setSelected(index);
                }}
              >
                {sheet.nameIndex === undefined ? sheet.name : changes[sheet.nameIndex]?.trim() || sheet.name}
              </button>
            ))}
          </nav>
        )}
        <div inert={busy} className="flex min-h-0 flex-1 flex-col">
          {review && <ReviewBar review={review} />}
          <StoryboardPageView
            review={review}
            originals={originals}
            key={page.id}
            page={page}
            draft={draft}
            draftKey={draftKey}
            outputs={turn.outputs}
            editing={editable && editing}
          />
        </div>
        {notes > 0 && (
          <footer className="flex shrink-0 items-center justify-between gap-2 border-t bg-muted/40 p-3 sm:px-6 sm:py-4">
            <p role="status" className="flex items-center gap-2 text-xs font-medium">
              <MessageSquareText aria-hidden="true" className="size-4 shrink-0 text-primary" />
              <span>{annotationCount} <span className="hidden sm:inline">dans le brouillon</span></span>
            </p>
            <Button type="button" className="rounded-lg" variant="secondary" onClick={close}>
              Voir dans le chat <ArrowRight aria-hidden="true" />
            </Button>
          </footer>
        )}
        {approval}
        {proposal && review && !notes && (turn.status === "ready" || !review.count) && (
          <ReviewFooter
            count={review.count}
            failure={proposal.failure}
            disabled={busy || proposal.loading}
            changed={!!proposal.needsPreview}
            preview={() => { close(); proposal.showPreview(); }}
            apply={() => { close(); proposal.apply?.(); }}
            discard={() => run(async () => { await proposal.dismiss(); close(); })}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
