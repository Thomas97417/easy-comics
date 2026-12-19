import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { zoom: number; changeZoom: (percent: number) => void };

export function ZoomControls({ zoom, changeZoom }: Props) {
  return (
    <div role="group" aria-label="Zoom" className="flex items-center justify-end">
      <Button type="button" variant="ghost" size="icon" className="size-9 rounded-md" aria-label="Zoom arrière" title="Zoom arrière (−)" disabled={zoom <= 50} onClick={() => changeZoom(zoom - 25)}>
        <Minus aria-hidden="true" className="size-[18px]" />
      </Button>
      <Button type="button" variant="ghost" className="h-9 w-14 rounded-md px-0 text-[13px] font-semibold tabular-nums" aria-label="Réinitialiser le zoom" title="Réinitialiser le zoom (0)" onClick={() => changeZoom(100)}>
        {zoom} %
      </Button>
      <Button type="button" variant="ghost" size="icon" className="size-9 rounded-md" aria-label="Zoom avant" title="Zoom avant (+)" disabled={zoom >= 300} onClick={() => changeZoom(zoom + 25)}>
        <Plus aria-hidden="true" className="size-[18px]" />
      </Button>
    </div>
  );
}
