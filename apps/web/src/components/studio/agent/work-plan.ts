import { isImageCommand, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { compositionRequest } from "@my-better-t-app/backend/agent/composition";
import { canDirect } from "@my-better-t-app/backend/agent/direction";
import { pendingRetouch } from "@my-better-t-app/backend/agent/retouch";
import type { Turn } from "./types";
import type { useProposal } from "./use-proposal";

type State = "done" | "running" | "waiting" | "next" | "stopped" | "error";
export type WorkStep = { label: string; state: State; detail?: string };
type Proposal = Pick<ReturnType<typeof useProposal>, "review" | "director" | "failure">;

// Derive the checklist from the same durable state after a reload or retry.
// Only the initial outline is predictive. The approved commands replace it.
export function workPlan(turn: Turn, plan?: AgentPlan, proposal?: Proposal): WorkStep[] {
  const { status, operations = [], outputs, direction } = turn;
  if (status === "answered" || (plan && !plan.commands.length)) return [];
  const request = compositionRequest(turn.text);
  const staged = operations.some(op => op.tool === "planArtwork") ||
    (!plan && !turn.trace?.revision && !turn.annotations?.length && request.staged);
  const review = proposal?.review;
  const retained = review?.plan ?? plan;
  const commands = plan?.commands ?? [];
  const complex = commands.length >= 3 || commands.filter(isImageCommand).length > 1 ||
    commands.some(c => c.tool === "createLayout" && c.frames.length > 1) ||
    new Set(commands.map(c => c.pageId)).size > 1;
  if (!staged && !complex && !direction && (plan || !request.multiple)) return [];

  const steps: WorkStep[] = [];
  const stopped = status === "dismissed";
  const applied = status === "applied";
  function add(label: string, state: State, detail?: string) {
    if (stopped && state !== "done") {
      if (!steps.some(s => s.state === "stopped")) steps.push({ label, state: "stopped" });
    } else steps.push({ label, state, detail });
  }

  const preparing = status === "failed" ? "error" : "running";
  const repair = operations.some(op => op.tool === "repairPlan" && op.status === "running");
  if (staged) {
    const artworkDone = !!plan || operations.some(op => op.tool === "planArtwork" &&
      (op.status === "done" || op.status === "corrected"));
    add("Découper la planche", artworkDone ? "done" : preparing, repair && !artworkDone ? "Correction" : undefined);
    add("Préparer les effets et le lettrage", plan ? "done" : artworkDone ? preparing : "next",
      repair && artworkDone ? "Correction" : undefined);
  } else {
    add(turn.replayedFrom ? "Reprendre le découpage" : "Préparer la composition", plan ? "done" : preparing,
      repair ? "Correction" : undefined);
  }

  const approval = status === "approval";
  const total = (approval ? retained : plan)?.commands.filter(isImageCommand).length;
  const empty = review?.count === 0;
  if (approval || (total && !turn.replayedFrom)) {
    const approved = outputs.length > 0 || status === "drawing" || status === "failed" || status === "ready" || applied;
    add("Valider le découpage", approved ? "done" : "waiting", approval ? empty ? "Aucun choix" : "À valider" : undefined);
  }
  if (total || (!plan && (staged || request.multiple))) {
    const generating = status === "drawing" || (status === "failed" && !!plan);
    const complete = total && outputs.length >= total;
    add(turn.replayedFrom ? "Réutiliser les illustrations" : "Illustrer les cases", complete ? "done" : generating ? preparing : "next",
      total ? `${outputs.length}/${total}` : "Prévu");
  }

  const ready = status === "ready";
  const preview = proposal?.director.current;
  const rendered = applied || !!preview || (!!direction && !proposal?.failure && !empty);
  const rendering = ready && !empty && !rendered;
  const warnings = preview && [...preview.checks.values()].some(check => check.warnings.length);
  add("Composer l’aperçu", rendered ? "done" : rendering ? proposal?.failure ? "error" : "running" : "next",
    warnings ? "À vérifier" : undefined);
  const partial = !!(review?.excluded.length || turn.excluded?.length);
  const directing = proposal?.director.pending;
  if (direction || directing || (retained && turn.settings.director && !partial && canDirect(retained))) {
    const error = direction?.stage === "failed" || !!proposal?.director.error;
    if (direction?.stage === "review") {
      const current = pendingRetouch(turn);
      add("Vérifier les raccords", current ? "running" : "waiting", current ? "Retouche n° " + current.image : "À vérifier");
    } else {
      add("Vérifier avec le Directeur", error ? "error" : direction?.stage === "complete" ? "done" : directing ? "running" : "next",
        direction?.stage === "comparing" ? "Comparaison" : undefined);
    }
  }
  const decision = ready && rendered && !directing && !empty;
  add("Appliquer au projet", applied ? "done" : decision ? "waiting" : "next",
    partial && applied ? "En partie" : decision ? "À valider" : empty && ready ? "Aucun choix" : undefined);
  return steps;
}
