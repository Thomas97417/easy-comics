import { Check } from "lucide-react";
import { useHydrated } from "@tanstack/react-router";
import { themes } from "@/components/theme-switcher";
import { useTheme } from "@/components/theme-provider";
import { SettingsPanel } from "./settings-card";
import "./theme-preview.css";

export function AppearancePanel() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();

  return (
    <SettingsPanel className="p-4 sm:p-6">
      <fieldset aria-describedby="theme-help" className="min-w-0 space-y-4">
        <legend className="sr-only">Thème de l’interface</legend>
        <p id="theme-help" className="text-sm leading-6 text-muted-foreground">
          Le thème sombre est activé par défaut. Le mode Système suit le réglage de votre appareil.
        </p>
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {themes.map(({ value, label, Icon }) => {
            const selected = hydrated && theme === value;
            return (
              <label key={value} className="block min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name="settings-theme"
                  value={value}
                  checked={selected}
                  onChange={() => setTheme(value)}
                  className="peer sr-only"
                />
                <span className="settings-theme-option block overflow-hidden rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring" data-selected={selected}>
                  <span className="settings-theme-preview grid place-items-center" data-preview-theme={value} aria-hidden="true">
                    <span className="settings-preview-sheet grid grid-cols-2 gap-0.5 sm:gap-1">
                      <span className="col-span-2" />
                      <span />
                      <span />
                    </span>
                    {selected && (
                      <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground sm:top-2 sm:right-2 sm:size-6">
                        <Check className="size-3 sm:size-4" strokeWidth={2.5} />
                      </span>
                    )}
                  </span>
                  <span className="flex min-h-12 flex-col items-center justify-center gap-1 border-t px-1 py-2 text-[0.7rem] font-bold sm:min-h-11 sm:flex-row sm:justify-start sm:gap-2 sm:px-3 sm:text-sm">
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {label}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </SettingsPanel>
  );
}
