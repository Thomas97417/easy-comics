export function authReturnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return;
  if (value.includes("\\") || Array.from(value).some((char) => char.charCodeAt(0) < 32)) return;
  return value;
}
