import { ArrowUp, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { compactNumber, fullNumber } from "@/lib/format-count";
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
  const [footerReturnVisible, setFooterReturnVisible] = useState(false);
  const scrolling = !!details;

  useEffect(() => {
    const comments = document.getElementById("commentaires");
    const reader = document.getElementById(returnTo);
    if (!comments || !reader || !window.IntersectionObserver) return;

    const footerReturn = !scrolling && !webtoon ? document.querySelector('footer a[href="#haut-de-page"]') : null;
    // L’ancre reste dans l’URL quand on remonte manuellement à la planche.
    // Attendre que le titre des commentaires ou la barre du lecteur soit visible.
    const observer = new window.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === comments) setInComments(entry.isIntersecting);
        if (entry.target === reader) setReaderVisible(entry.isIntersecting);
        if (entry.target === footerReturn) setFooterReturnVisible(entry.isIntersecting);
      }
    }, { rootMargin: "-56px 0px -64px" });
    observer.observe(comments);
    if (footerReturn) observer.observe(footerReturn);
    if (!scrolling && !webtoon) observer.observe(reader);
    return () => observer.disconnect();
  }, [returnTo, scrolling, webtoon]);

  const comments = `Commentaires (${fullNumber.format(count)})`;
  const floating = inComments && (webtoon || (!scrolling && !readerVisible && !footerReturnVisible));
  const label = inComments ? "Retour à la lecture" : comments;
  const link = (
    <a
      href={inComments ? `#${returnTo}` : "#commentaires"}
      onClick={inComments ? details?.returnToReading : details?.rememberPosition}
      aria-label={label} title={label}
      className={floating
        ? "fixed right-4 bottom-4 z-10 inline-flex h-11 items-center gap-2 rounded-md border bg-background px-3 text-[13px] font-semibold text-primary shadow-sm hover:bg-muted"
        : "inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium hover:bg-muted hover:text-foreground"}
    >
      {inComments ? (
        <>
          <ArrowUp aria-hidden="true" className="size-4 text-primary" />
          <span className={floating ? "hidden sm:inline" : "hidden xl:inline"}>Retour à la lecture</span>
        </>
      ) : (
        <><MessageCircle aria-hidden="true" className="size-[17px]" /> {compactNumber.format(count)}</>
      )}
    </a>
  );
  // Le webtoon garde son compteur dans le bloc de fin, même quand les commentaires sont visibles.
  if (webtoon) return <><ChapterCommentsButton count={count} label={comments} />{inComments && link}</>;
  return link;
}
