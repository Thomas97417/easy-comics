import { v, type Infer } from "convex/values";
import { providerForModel } from "./models";

// Only personal charges are exposed. A missing provider amount is distinct from a free call.
export const charge = v.union(v.literal("included"), v.object({ amount: v.number(), known: v.boolean() }));
export const turnCosts = v.object({ chat: charge, images: v.array(charge) });
export type Charge = Infer<typeof charge>;
type Totals = { spent: number; costKnown: boolean };
type Costs = Infer<typeof turnCosts>;

export function attemptCharge(model: string, cost?: number): Charge {
  return providerForModel(model) === "trame" ? "included" : { amount: cost ?? 0, known: cost !== undefined };
}

// Until the first illustration is approved, the cumulative total covers only chat attempts.
export function chatCosts(model: string, { spent, costKnown }: Totals): Costs {
  const included = providerForModel(model) === "trame" && spent === 0 && costKnown;
  return { chat: included ? "included" : { amount: spent, known: costKnown }, images: [] };
}

function imageCharge(previous: Charge | undefined, included: boolean, cost?: number): Charge {
  if (included) return previous ?? "included";
  const prior = previous === "included" ? undefined : previous;
  return {
    amount: (prior?.amount ?? 0) + (cost ?? 0),
    known: (prior?.known ?? true) && cost !== undefined,
  };
}

export function imageTotals(turn: Totals & {
  settings: { imageModel: string };
  outputs: readonly string[];
  costs?: Costs;
}, cost?: number) {
  const included = providerForModel(turn.settings.imageModel) === "trame";
  const totals = included ? {} : {
    spent: turn.spent + (cost ?? 0),
    costKnown: turn.costKnown && cost !== undefined,
  };
  if (!turn.costs) return totals;

  // An unsuccessful but billed attempt belongs to the same image as its retry.
  const index = turn.outputs.length;
  const images = [...turn.costs.images];
  images[index] = imageCharge(images[index], included, cost);
  return { ...totals, costs: { chat: turn.costs.chat, images } };
}
