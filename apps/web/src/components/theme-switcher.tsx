import { Monitor, Moon, Sun } from "lucide-react";
import { useHydrated } from "@tanstack/react-router";
import { useTheme } from "./theme-provider";

export const themes = [
  { value: "dark", label: "Sombre", Icon: Moon },
  { value: "light", label: "Clair", Icon: Sun },
  { value: "system", label: "Système", Icon: Monitor },
] as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  return (
    <fieldset className="flex items-center rounded-full border border-white/30 p-0.5">
      <legend className="sr-only">Thème du site</legend>
      {themes.map(({ value, label, Icon }) => (
        <label key={value} title={label} className="cursor-pointer">
          <input
            type="radio" name="footer-theme" value={value}
            className="peer sr-only" aria-label={label}
            checked={hydrated && theme === value} onChange={() => setTheme(value)}
          />
          <span className="grid size-8 place-items-center rounded-full text-white/75 peer-not-checked:hover:text-white peer-checked:bg-white peer-checked:text-black peer-focus-visible:outline-2 peer-focus-visible:outline-brand sm:size-9">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        </label>
      ))}
    </fieldset>
  );
}
