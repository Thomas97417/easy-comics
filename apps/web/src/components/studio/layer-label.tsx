import type { LayerChange } from "./agent/proposal-layers";

export function LayerLabel({ name, change, group }: { name: string; change?: LayerChange; group?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate" title={name}>{name}</span>
      {change && (
        <span className="block truncate text-[10px] leading-3 font-semibold text-brand">
          {change === "new" ? (group ? "Nouveau groupe" : "Nouveau calque") : (
            <><span className="sr-only">Modifications </span>À valider</>
          )}
        </span>
      )}
    </span>
  );
}
