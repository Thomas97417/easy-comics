import { useState } from "react";

type Panel = "layers" | "properties";
export type PanelPosition = "docked" | "drawer" | "closed";
type Preferences = { wide: Panel[]; compact: Panel[] };

const minCanvas = 360;

export function useStudioPanels(width: number) {
  const minPanel = width >= 1280 ? 248 : 230;
  // Un volet étroit démarre sans panneaux et conserve ses propres réglages.
  const mode = !width || width >= 1040 ? "wide" : "compact";
  const capacity = mode === "wide" ? 2 : Math.max(0, Math.floor((width - minCanvas) / minPanel));
  const [preferences, setPreferences] = useState<Preferences>({
    wide: ["layers", "properties"],
    compact: [],
  });
  const [drawer, setDrawer] = useState<Panel | null>(null);
  const docked = preferences[mode].slice(0, capacity);

  // Un tiroir temporaire ne doit pas recouvrir une planche qui vient de changer de largeur.
  const [previousCapacity, setPreviousCapacity] = useState(capacity);
  if (capacity !== previousCapacity) {
    setPreviousCapacity(capacity);
    setDrawer(null);
  }

  function position(panel: Panel): PanelPosition {
    return docked.includes(panel) ? "docked" : drawer === panel ? "drawer" : "closed";
  }

  function show(panel: Panel) {
    if (docked.includes(panel)) return setDrawer(null);
    if (docked.length >= capacity) return setDrawer(panel);
    setDrawer(null);
    setPreferences({ ...preferences, [mode]: [...docked, panel] });
  }

  function toggle(panel: Panel) {
    if (position(panel) === "closed") return show(panel);
    setDrawer(null);
    if (docked.includes(panel)) {
      setPreferences({ ...preferences, [mode]: docked.filter(id => id !== panel) });
    }
  }

  return {
    layers: position("layers"),
    properties: position("properties"),
    minPanel,
    extra: Math.max(0, width - minCanvas - docked.length * minPanel),
    drawer,
    closeDrawer: () => setDrawer(null),
    toggle,
    show,
  };
}

export type StudioPanels = ReturnType<typeof useStudioPanels>;
