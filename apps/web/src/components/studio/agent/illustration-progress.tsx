import { Card } from "@/components/ui/card";
import { Elapsed } from "./operation-line";
import "./illustration-progress.css";

type Props = { image: number; total: number; startedAt?: number };

export function IllustrationProgress({ image, total, startedAt }: Props) {
  return (
    <Card className="@container size-full gap-0 rounded-md border py-0 ring-0">
      <div aria-hidden className="illustration-preview relative isolate flex-1 overflow-hidden bg-accent">
        <span className="illustration-sheen absolute inset-0 -z-10" />
      </div>
      <div className="flex min-h-6 items-center gap-1 px-1.5 py-1 text-[clamp(10px,8cqw,11px)] leading-4">
        <span role="status" aria-label="Génération en cours" className="min-w-0 flex-1 truncate font-medium">
          {total === 1 ? "Génération…" : `Image ${image} sur ${total}`}
        </span>
        {startedAt !== undefined && <Elapsed key={startedAt} startedAt={startedAt} />}
      </div>
    </Card>
  );
}
