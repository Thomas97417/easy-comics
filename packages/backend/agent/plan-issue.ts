export class PlanIssue extends Error {
  constructor(message: string, readonly reason: "invalid" | "locked" | "missing" | "page" | "duplicate" | "frame") {
    super(message);
  }
}

export function ensure(
  ok: unknown,
  message = "Découpage invalide. Précisez les cases ou les calques à modifier.",
  reason: PlanIssue["reason"] = "invalid",
): asserts ok {
  if (!ok) throw new PlanIssue(message, reason);
}
