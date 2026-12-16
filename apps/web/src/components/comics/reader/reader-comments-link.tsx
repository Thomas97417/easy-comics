import { ArrowUp, ChevronUp, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { compactNumber, fullNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";
import type { ReaderDetails } from "./use-reader-position";

export function ChapterCommentsButton({ count, label }: { count: number; label: string }) {
  return (
    <a href="#commentaires" aria-label={label} title={label}
      className="inline-flex h-10 items-center gap-2 rounded-md border px-4 hover:bg-muted max-[460px]:px-2.5 dark:border-input">
      <MessageCircle aria-hidden="true" className="size-4" />
      <span className="comic-type text-lg max-[460px]:text-base max-[420px]:sr-only">Commentaires</span>
      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground/10 px-1.5 text-xs font-bold tabular-nums">
        {compactNumber.format(count)}
      </span>
    </a>
  );
}

export function ReaderCommentsLink({ count, webtoon, details }: { count: number; webtoon?: boolean; details?: ReaderDetails }) {
  const returnTo = webtoon ? "fin-du-chapitre" : "haut-de-page";
  const [inComments, setInComments] = useState(false);
  const [readerVisible, setReaderVisible] = useState(true);
  const scrolling = !!details;

  useEffect(() => {
    const comments = document.getElementById("commentaires");
    const reader = document.getElementById(returnTo);
    if (!comments || !reader || !window.IntersectionObserver) return;

    // L’ancre reste dans l’URL quand on remonte manuellement à la planche.
    // Attendre que le titre des commentaires ou la barre du lecteur soit visible.
    const observer = new window.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === comments) setInComments(entry.isIntersecting);
        if (entry.target === reader) setReaderVisible(entry.isIntersecting);
      }
    }, { rootMargin: "-56px 0px -64px" });
    observer.observe(comments);
    if (!scrolling && !webtoon) observer.observe(reader);
    return () => observer.disconnect();
  }, [returnTo, scrolling, webtoon]);

  const comments = `Commentaires (${fullNumber.format(count)})`;
  // Le bloc de fin et les commentaires peuvent être visibles en même temps.
  // Garder le compteur en place et proposer le retour séparément.
  if (webtoon) return (
    <>
      <ChapterCommentsButton count={count} label={comments} />
      {inComments && (
        <a href={`#${returnTo}`} aria-label="Retour à la lecture" title="Retour à la lecture"
          className="fixed right-4 bottom-4 z-10 inline-flex h-11 items-center gap-2 rounded-md border bg-background px-3 text-[13px] font-semibold text-primary shadow-sm hover:bg-muted">
          <ArrowUp aria-hidden="true" className="size-4" />
          <span className="hidden sm:inline">Retour à la lecture</span>
        </a>
      )}
    </>
  );

  const label = inComments ? "Retour à la lecture" : comments;
  const floating = !scrolling && inComments && !readerVisible;
  return (
    <a
      href={inComments ? `#${returnTo}` : "#commentaires"}
      onClick={inComments ? details?.returnToReading : details?.rememberPosition}
      aria-label={label} title={inComments ? `${label} · ${comments}` : comments}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium hover:bg-muted hover:text-foreground",
        inComments && "text-primary",
        floating && "fixed top-3 right-4 z-10 border bg-background px-3 shadow-sm",
      )}
    >
      <MessageCircle aria-hidden="true" className="size-[17px]" /> {compactNumber.format(count)}
      {inComments && <ChevronUp aria-hidden="true" className="size-4" />}
    </a>
  );
}
