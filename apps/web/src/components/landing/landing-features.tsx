import { comicWidth } from "@/components/comics/comic-layout";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import { comicFonts } from "@/lib/comic/fonts";
import { cn } from "@/lib/utils";

const features = [
  {
    image: "cases",
    alt: "Une case de manga entourée de poignées de redimensionnement",
    title: "Cases et cadrage",
    description: "Choisissez une grille, ajustez les marges et recadrez chaque dessin.",
  },
  {
    image: "bulles",
    alt: "Une bulle de dialogue « Et si… » et un éclat « BAM ! »",
    title: "Bulles et lettrage",
    description: `Personnalisez vos dialogues avec ${bubblePresets.length} modèles de bulles et ${Object.keys(comicFonts).length} polices.`,
  },
  {
    image: "calques",
    alt: "Une carpe koï, une vague et un paysage sur trois calques superposés",
    title: "Images et calques",
    description: "Superposez vos images, groupez les calques et réglez leur opacité.",
  },
  {
    image: "publication",
    alt: "Un avion en papier s’envole d’une pile de planches terminées",
    title: "Export et partage",
    description: "Exportez en PNG, JPEG ou PDF et publiez votre série sur Trame.",
  },
];

export function LandingFeatures() {
  return (
    <section id="fonctionnalites" aria-labelledby="features-title" className="border-b bg-muted/40">
      <div className={cn(comicWidth, "py-8 sm:py-11")}>
        <h2 id="features-title" className="comic-type section-title mb-5 text-3xl sm:mb-7 sm:text-[2.4rem]">
          Les outils de l’atelier
        </h2>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-5 xl:gap-x-6">
          {features.map(({ image, alt, title, description }) => (
            <li key={image}>
              <img
                src={`/comic/atelier/${image}.webp`} alt={alt} width={768} height={512}
                loading="lazy" decoding="async" className="block h-auto w-full rounded-md shadow-[3px_4px_0_#000]"
              />
              <h3 className="mt-4 text-base font-bold tracking-tight max-[360px]:text-[15px] sm:mt-5 sm:text-lg xl:text-xl">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-pretty text-muted-foreground sm:text-sm">{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
