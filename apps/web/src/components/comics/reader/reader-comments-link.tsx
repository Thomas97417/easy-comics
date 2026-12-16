import { ChevronUp, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { compactNumber, fullNumber } from "@/lib/format-count";
import { cn } from "@/lib/utils";
import type { ReaderDetails } from "./use-reader-position";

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
    if (!scrolling) observer.observe(reader);
    return () => observer.disconnect();
  }, [returnTo, scrolling]);

  const comments = `Commentaires (${fullNumber.format(count)})`;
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
        floating && "fixed right-4 z-10 border bg-background px-3 shadow-sm",
        floating && (webtoon ? "bottom-4" : "top-3"),
      )}
    >
      <MessageCircle aria-hidden="true" className="size-[17px]" /> {compactNumber.format(count)}
      {inComments && <ChevronUp aria-hidden="true" className="size-4" />}
    </a>
  );
}
