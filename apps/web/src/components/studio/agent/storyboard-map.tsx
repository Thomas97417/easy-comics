import type { StoryboardPage } from "@/lib/comic/agent/storyboard";
import { cn } from "@/lib/utils";
import { SavedImage, Thumbnail } from "./thumbnail";
import type { StepProps } from "./storyboard-steps";
import { sectionKeys } from "@/lib/comic/agent/storyboard-content";

export function PageMap({ page, active, jump, draftKey, outputs, review, originals }: Pick<StepProps, "draftKey" | "outputs" | "review" | "originals"> & {
  page: StoryboardPage;
  active?: number;
  jump: (index: number) => void;
}) {
  if (!page.size) return null;
  const { width, height } = page.size;
  return (
    <aside aria-label="Vue d’ensemble" className="studio-scroll-area hidden w-[26%] shrink-0 overflow-y-auto border-r bg-muted/40 p-4 md:block">
      <div
        className="relative mx-auto overflow-hidden border border-input bg-background shadow-sm"
        style={{ aspectRatio: width / height, maxWidth: `max(4rem, 55dvh * ${width / height})` }}
      >
        {page.sections.map(({ bounds, number, steps, frameId }, index) => {
          if (!bounds) return null;
          const illustration = steps.find((step) => step.illustration && !review?.excluded.includes(String(step.index)))?.illustration;
          const output = illustration && outputs[illustration - 1];
          const original = frameId && originals?.get(frameId);
          const refused = review && sectionKeys(page.sections[index], review.keys).every((key) => review.excluded.includes(key));
          return (
            <button
              type="button"
              key={index}
              aria-label={`Aller à la case ${number}`}
              aria-current={active === index || undefined}
              data-refused={refused || undefined}
              onClick={() => jump(index)}
              className="group absolute grid place-items-center overflow-hidden border border-input bg-muted text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-primary focus-visible:-outline-offset-2 aria-current:border-2 aria-current:border-primary aria-current:bg-accent aria-current:text-accent-foreground data-refused:border-dashed data-refused:opacity-50 data-refused:line-through"
              style={{
                left: `${100 * bounds.x / width}%`, top: `${100 * bounds.y / height}%`,
                width: `${100 * bounds.width / width}%`, height: `${100 * bounds.height / height}%`,
              }}
            >
              {output && <SavedImage draftKey={draftKey} file={output} alt="" className="absolute inset-0 size-full rounded-none border-0" />}
              {!output && original && <Thumbnail source={original} alt="" className="absolute inset-0 size-full rounded-none border-0" />}
              <span className={cn(
                "relative grid size-6 place-items-center rounded-full group-aria-current:bg-primary group-aria-current:text-primary-foreground",
                (output || original) && "bg-background text-foreground",
              )}>{number}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
