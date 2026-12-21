export function formatPrice(amount: number, currency: string) {
  const format = new Intl.NumberFormat("fr-FR", { style: "currency", currency });
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}
