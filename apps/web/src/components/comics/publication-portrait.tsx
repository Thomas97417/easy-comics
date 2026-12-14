import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export const publicationPortraitFrame = "aspect-[5/7] overflow-hidden rounded-xl border border-foreground/10 bg-muted";

export function PublicationPortrait({ cover, title, detail }: { cover: string | null; title: string; detail: string }) {
  return (
    <>
      <div className={cn(
        publicationPortraitFrame,
        "grid place-items-center text-muted-foreground group-hover:border-brand/60 motion-safe:transition-colors",
      )}>
        {cover ? (
          <img
            src={cover} alt="" loading="lazy" decoding="async"
            className="size-full min-h-0 min-w-0 object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]"
          />
        ) : <BookOpen className="size-8" aria-hidden="true" />}
      </div>
      <div className="mt-2 space-y-0.5 px-1 text-center">
        <h3 className="line-clamp-2 text-sm leading-tight font-medium text-balance wrap-anywhere group-hover:text-primary sm:text-[15px]">
          {title}
        </h3>
        <p className="truncate text-xs leading-5 text-muted-foreground" title={detail}>{detail}</p>
      </div>
    </>
  );
}
