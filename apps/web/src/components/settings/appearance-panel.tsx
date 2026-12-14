import { Check } from "lucide-react";
import { useHydrated } from "@tanstack/react-router";
import { themes } from "@/components/theme-switcher";
import { useTheme } from "@/components/theme-provider";
import "./theme-preview.css";

export function AppearancePanel() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();

  return (
    <div className="space-y-3">
      <h2 id="appearance-theme-title" className="section-title comic-type text-2xl">Thème de l’interface</h2>
      <fieldset aria-labelledby="appearance-theme-title" aria-describedby="theme-help" className="min-w-0 space-y-4">
        <p id="theme-help" className="text-sm leading-6 text-muted-foreground">
          Le thème sombre est activé par défaut. Le mode Système suit le réglage de votre appareil.
        </p>
        <div className="grid grid-cols-3 gap-2 pe-0.5 sm:gap-4">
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
                <span
                  className="settings-panel settings-framed-card settings-theme-option block overflow-hidden rounded-sm bg-card peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
                  data-selected={selected}
                >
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
                  <span className="print-panel flex min-h-12 flex-col items-center justify-center gap-1 border-t bg-muted/45 px-1 py-2 sm:min-h-11 sm:flex-row sm:justify-start sm:gap-2 sm:px-3">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                    <span className="comic-type print-title text-xs sm:text-base">{label}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
