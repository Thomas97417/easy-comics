import type { Charge } from "@my-better-t-app/backend/agent/costs";

const usd = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 });

export function money(cost: number) {
  return cost > 0 && cost < 0.00005 ? `< ${usd.format(0.0001)}` : usd.format(cost);
}

export function chargeLabel(charge: Charge) {
  if (charge === "included") return "Inclus avec Trame";
  if (charge.known) return money(charge.amount);
  return charge.amount > 0 ? `${money(charge.amount)} (partiel)` : "Non communiqué";
}
