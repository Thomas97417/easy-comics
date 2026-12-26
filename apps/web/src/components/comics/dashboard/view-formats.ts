import type { ChartConfig } from "@/components/ui/chart";

export const viewFormats = {
  comics: { label: "BD et mangas", color: "var(--brand)" },
  webtoons: { label: "Webtoons", theme: { light: "#974012", dark: "#ffb578" } },
} satisfies ChartConfig;

export type ViewFormat = keyof typeof viewFormats;
