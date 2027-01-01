import { ArrowRight, PanelsTopLeft, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type StartPath = "story" | "blank" | "sample";

type Props = {
  webtoon: boolean;
  onFormat: (webtoon: boolean) => void;
  onChoose: (path: StartPath) => void;
};

const formats = [
  { vertical: false, icon: PanelsTopLeft, label: "Planches", detail: "Page par page" },
  { vertical: true, icon: Smartphone, label: "Webtoon", detail: "Défilement vertical" },
];

function FormatSwitch({ webtoon, onFormat }: Pick<Props, "webtoon" | "onFormat">) {
  return (
    <div role="group" aria-label="Format de lecture" className="flex gap-0.5 rounded-xl border bg-muted p-0.5">
      {formats.map(({ vertical, icon: Icon, label, detail }) => (
        <Button key={label} type="button" variant="ghost" title={detail} aria-pressed={webtoon === vertical}
          onClick={() => onFormat(vertical)}
          className={cn("h-10 flex-1 rounded-lg px-4 text-[13px] sm:text-sm", webtoon === vertical
            ? "border-border bg-card shadow-sm hover:bg-card [&_svg]:text-primary" : "text-muted-foreground")}>
          <Icon aria-hidden="true" /> {label}
        </Button>
      ))}
    </div>
  );
}

const card = "group flex min-w-0 items-center overflow-hidden rounded-xl border bg-card text-left transition-colors hover:border-primary hover:bg-accent/40";
const arrow = "size-[18px] shrink-0 text-muted-foreground group-hover:text-primary motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5";

export function ProjectChoices({ webtoon, onFormat, onChoose }: Props) {
  const paths = [
    { id: "story", title: "Écrire dans Trame", image: "atelier/bulles",
      detail: "Notez une idée, collez un scénario ou organisez vos scènes." },
    { id: "blank", title: webtoon ? "Webtoon vierge" : "Page blanche", image: "plume",
      detail: webtoon ? "Dessinez une séquence ou importez un chapitre." : "Dessinez sur une planche ou importez vos images." },
  ] as const;

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="comic-type text-[2rem] sm:text-[2.5rem]">Nouveau projet</h1>
          <p className="mt-2 text-[13px] text-muted-foreground sm:text-sm">Choisissez le format et votre point de départ.</p>
        </div>
        <FormatSwitch webtoon={webtoon} onFormat={onFormat} />
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4">
        {paths.map(({ id, title, image, detail }) => (
          <button type="button" key={id} onClick={() => onChoose(id)} aria-label={title} aria-description={detail}
            className={cn(card, "sm:flex-col sm:items-stretch")}>
            <span className="relative min-h-24 w-1/4 shrink-0 self-stretch overflow-hidden sm:h-[clamp(8rem,22dvh,13rem)] sm:w-full">
              <img src={`/comic/${image}.webp`} alt="" className={cn("absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105",
                id === "blank" && "object-[68%_55%]")} />
            </span>
            <span className="flex min-w-0 flex-1 items-center justify-between gap-2 p-3 sm:p-4 sm:px-5">
              <span>
                <strong className="block text-[15px] leading-5 font-semibold tracking-tight sm:text-[17px]">{title}</strong>
                <span className="mt-1 block text-xs leading-snug text-pretty text-muted-foreground sm:text-[13px]">{detail}</span>
              </span>
              <ArrowRight className={arrow} aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      <button type="button" className={cn(card, "gap-3 p-2.5 pr-4 sm:gap-4 sm:pr-5")} onClick={() => onChoose("sample")}>
        <img src="/comic/le-messager.webp" alt="" className="size-12 rounded-lg object-cover object-[50%_33%] sm:h-14 sm:w-20" />
        <span className="flex-1">
          <strong className="block text-sm font-semibold">Créer à partir d’un exemple</strong>
          <span className="text-xs text-muted-foreground sm:text-[13px]">Une copie modifiable de la première page de « La Cité d’Apex ».</span>
        </span>
        <ArrowRight className={arrow} aria-hidden="true" />
      </button>
    </>
  );
}
