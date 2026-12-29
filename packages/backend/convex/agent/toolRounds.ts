"use node";
import { createHash } from "node:crypto";
import type { ModelMessage } from "@tanstack/ai";
import { isStoryProposal, type PlanningOperation } from "../../agent/activity";
import { checkScope, proposalScope } from "../../agent/activity-details";
import type { Doc } from "../_generated/dataModel";
import type { Boards } from "./storyTools";

type Tool = PlanningOperation["tool"];
type Consultation = {
  name: Tool; call: number; index: number; input: string; scope?: string; outcome?: string;
};
export type ToolHistory = {
  messages: ModelMessage[]; consulted: Consultation[]; closed: boolean;
  stalled?: number; retryAfter?: number;
};

// A round may contain many parallel tools. A single new observation in that
// round resets the guard. There is no limit on productive rounds.
const stalledRounds = 3;

function fingerprint(value: unknown) {
  // Object key order can change between providers or across worker handoffs.
  const text = JSON.stringify(value, (_, item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  });
  return createHash("sha256").update(text).digest("base64url");
}

function consultation(name: Tool, args: unknown, call: number, index: number): Consultation {
  return { name, call, index, input: fingerprint([name, args]), scope: checkScope(name, args) };
}

function observation({ name, scope }: Consultation, op: PlanningOperation, result: unknown) {
  // Different invalid IDs can yield the same diagnostic. Once a proposal
  // passes, repeatedly rewording it does not count as another discovery.
  if (isStoryProposal(name))
    return [name, scope, op.status === "review" ? op.detail : "validated"];
  // A measurement that still overflows can be useful on another bubble.
  // Compare the measured result, not just its pass/fail flag.
  if ((name === "measureText" || name === "validateLayout") &&
      result && typeof result === "object" && !("error" in result)) return [name, scope, result];
  if (op.status === "review") return [name, "review"];
  // Compare the actual lookup result, not a changing search query or offset.
  return [name, result];
}

export function toolRounds(
  history: ToolHistory | undefined, operations: PlanningOperation[],
  boards: Boards | undefined, drafts: Doc<"agentTurns">["storyProposals"],
) {
  // Older tickets stored raw arguments twice. Keep only a signature and the
  // scope needed to reconcile corrections outside the SDK message history.
  const consulted = (history?.consulted ?? []).map(item => "args" in item
    ? consultation(item.name, item.args, item.call, item.index) : item);
  const known = new Set(consulted.map(item => item.outcome));
  const pending = new Map<string, Consultation>();
  const recovering = history?.retryAfter !== undefined;
  const retained = new Set(recovering ? drafts?.map(d => d.scope) : []);
  let progressed = false;
  let closed = history?.closed ?? false;

  function available(name: string) {
    if (name === "proposeSeries") return !!boards?.series && !retained.has("collection");
    if (name === "proposeStoryChanges")
      return (!!boards?.chapter && !retained.has("chapter")) || (!!boards?.series && !retained.has("series"));
    if (name === "proposeReferences") return !!boards && !retained.has("references");
    return !recovering;
  }

  return {
    available,
    get closed() { return closed; },
    checkProgress(previous: number, hasTools: boolean) {
      // Only a failed JSON answer may resume without a preceding tool call.
      closed = !hasTools || (previous > 0 && previous !== history?.retryAfter &&
        (!consulted.some(c => c.call === previous) || (history?.stalled ?? 0) >= stalledRounds));
    },
    begin(name: Tool, id: string, args: unknown, call: number) {
      const area = proposalScope(name, args);
      if (closed || !available(name) || (area && retained.has(area)))
        return "Utilise les résultats disponibles sans répéter les opérations validées.";
      if (area && consulted.some(c => c.call === call && c.scope === area))
        return "Regroupe les modifications du même périmètre dans un seul lot.";
      const item = consultation(name, args, call, operations.length);
      // Parallel invocations have not returned their results to the model yet.
      if (consulted.some(c => c.call < call && c.input === item.input))
        return "Consultation déjà effectuée. Réutilise son résultat.";
      consulted.push(item);
      pending.set(id, item);
    },
    take(id: string) {
      const item = pending.get(id);
      pending.delete(id);
      return item;
    },
    finish(item: Consultation, result: unknown) {
      const op = operations[item.index];
      item.outcome = fingerprint(observation(item, op, result));
      if (!known.has(item.outcome)) progressed = true;
      if (!item.scope || op.status !== "done") return;
      for (const earlier of consulted) {
        if (earlier.call < item.call && earlier.scope === item.scope && operations[earlier.index].status === "review")
          operations[earlier.index] = { ...operations[earlier.index], status: "corrected" };
      }
    },
    retryProposal(call: number): ToolHistory | undefined {
      if (recovering || closed) return;
      const rejected = consulted.some(({ name, index }) =>
        isStoryProposal(name) && available(name) &&
        operations[index].status === "review");
      // Reuse the encrypted tool results even if the answer failed before
      // the first proposal. Never pay to rewrite an already verified batch.
      if (rejected || !drafts?.length)
        return { messages: [], consulted: [], closed: false, ...history, retryAfter: call };
    },
    history(messages: ModelMessage[]): ToolHistory {
      return {
        messages: [...(history?.messages ?? []), ...messages], consulted, closed,
        stalled: progressed ? 0 : (history?.stalled ?? 0) + 1, retryAfter: history?.retryAfter,
      };
    },
  };
}
