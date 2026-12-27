export const dayMs = 86_400_000;

export function utcDay(time: number) {
  return Math.floor(time / dayMs);
}
