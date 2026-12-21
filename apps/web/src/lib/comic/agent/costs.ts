import type { Charge } from "@my-better-t-app/backend/agent/costs";

const usd = { style: "currency", currency: "USD" } as const;
const detailed = new Intl.NumberFormat("fr-FR", { ...usd, maximumFractionDigits: 4 });
const compact = new Intl.NumberFormat("fr-FR", { ...usd, currencyDisplay: "narrowSymbol" });

export function money(amount: number, display: "detailed" | "compact" = "detailed") {
  const format = display === "compact" ? compact : detailed;
  const unit = display === "compact" ? 0.01 : 0.0001;
  if (amount > 0 && amount < unit / 2) return `< ${format.format(unit)}`;
  if (amount < 0 && amount > -unit / 2) return `> ${format.format(-unit)}`;
  return format.format(amount);
}

export function chargeLabel(charge: Charge) {
  if (charge === "included") return "Inclus avec Trame";
  if (charge.known) return money(charge.amount);
  return charge.amount > 0 ? `${money(charge.amount)} (partiel)` : "Non communiqué";
}
