import { Images, LayoutGrid, Download } from "lucide-react";
import { cn } from "@/lib/utils";

const features = [
  {
    title: "Importez vos images",
    description: "Rassemblez vos dessins, photos ou illustrations et ajustez leur cadrage dans chaque case.",
    Icon: Images,
    accent: "bg-[#f0e7ff] text-[#603bbc]",
  },
  {
    title: "Composez vos planches",
    description: "Organisez vos cases et vos calques, puis ajoutez des titres, des textes et des bulles de dialogue.",
    Icon: LayoutGrid,
    accent: "bg-[#ffecdf] text-[#853c20]",
  },
  {
    title: "Partagez votre BD",
    description: "Exportez une page en PNG ou JPEG, ou rassemblez toutes vos planches dans un seul PDF.",
    Icon: Download,
    accent: "bg-[#e2f0e9] text-[#2a614c]",
  },
];

export function LandingFeatures() {
  return (
    <ul className="mt-7 grid gap-3 sm:gap-4 lg:grid-cols-3">
      {features.map(({ title, description, Icon, accent }) => (
        <li key={title} className="rounded-2xl border bg-card p-5 sm:p-6">
          <div className={cn("grid size-11 place-items-center rounded-lg", accent)}>
            <Icon className="size-[21px]" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-[1.05rem] font-bold tracking-tight">{title}</h3>
          <p className="mt-1.5 max-w-[34ch] text-sm leading-6 text-muted-foreground">{description}</p>
        </li>
      ))}
    </ul>
  );
}
