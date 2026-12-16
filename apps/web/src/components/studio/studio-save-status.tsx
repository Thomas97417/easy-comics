import { useEffect, useState } from "react";
import { CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";

const statuses = {
  saving: {
    Icon: LoaderCircle,
    label: "Enregistrement…",
    detail: "Enregistrement sur cet appareil",
    className: "motion-safe:animate-spin",
  },
  saved: {
    Icon: CircleCheck,
    label: "Brouillon local",
    detail: "Enregistré sur cet appareil",
    className: "text-[#338469] dark:text-emerald-400",
  },
  cloud: {
    Icon: CircleCheck,
    label: "Enregistré dans Mes créations",
    detail: "Enregistré dans Mes créations",
    className: "text-[#338469] dark:text-emerald-400",
  },
  failed: {
    Icon: TriangleAlert,
    label: "Sauvegarde indisponible",
    detail: "Le navigateur n’a pas pu enregistrer ce projet",
    className: "text-destructive",
  },
};

type SaveStatus = keyof typeof statuses;

const savingDelay = 400;
const minimumSavingTime = 500;
const successDelay = 150;

export function StudioSaveStatus({ status }: { status: SaveStatus }) {
  const [display, setDisplay] = useState<{ status: SaveStatus | null; shownAt: number }>({
    status: status === "saving" ? null : status,
    shownAt: 0,
  });

  useEffect(() => {
    if (display.status === status) return;

    let delay = 0;
    if (status === "saving") {
      delay = savingDelay;
    } else if (status !== "failed" && display.status === "saving") {
      delay = Math.max(0, minimumSavingTime - (performance.now() - display.shownAt));
    } else if (status !== "failed" && display.status !== null) {
      delay = successDelay;
    }

    const show = () => setDisplay({ status, shownAt: performance.now() });
    if (delay === 0) {
      show();
      return;
    }
    const timeout = window.setTimeout(show, delay);
    return () => window.clearTimeout(timeout);
  }, [status, display]);

  const visible = display.status && statuses[display.status];
  return (
    <span
      title={visible?.detail}
      role="status"
      className="mr-0.5 flex min-h-3.5 min-w-3.5 items-center gap-1.5 text-[11px] font-medium text-muted-foreground sm:mr-2"
    >
      {visible && (
        <>
          <visible.Icon aria-hidden="true" className={`size-3.5 ${visible.className}`} />
          <span className="sr-only md:not-sr-only max-[1152px]:group-has-data-series/studio-header:sr-only">{visible.label}</span>
        </>
      )}
    </span>
  );
}
