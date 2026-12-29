import { ArrowDown } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IconButton } from "../studio-controls";

type Props = { visible: boolean; latest?: string; children: ReactNode; footer?: ReactNode };

export function MessageViewport({ visible, latest, children, footer }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);

  function scrollToLatest() {
    const element = viewport.current;
    if (element) element.scrollTop = element.scrollHeight;
    setFollowing(true);
  }

  useLayoutEffect(() => {
    if (visible) scrollToLatest();
  }, [visible, latest]);

  // La largeur du volet, le texte en cours de génération et les images changent la hauteur du fil.
  useLayoutEffect(() => {
    const element = viewport.current;
    const messages = content.current;
    if (!visible || !following || !element || !messages || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { element.scrollTop = element.scrollHeight; });
    observer.observe(element);
    observer.observe(messages);
    return () => observer.disconnect();
  }, [visible, following]);

  return <>
    <div className="relative min-h-0 flex-1">
      <div ref={viewport} className="studio-scroll-area h-full overflow-y-auto overscroll-contain [scrollbar-gutter:auto]"
        onScroll={event => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          setFollowing(scrollHeight - scrollTop - clientHeight < 72);
        }}>
        <div ref={content}>{children}</div>
      </div>
      {!following && (
        <IconButton label="Aller au dernier message" onClick={scrollToLatest}
          className="absolute bottom-2 left-1/2 size-8 -translate-x-1/2 rounded-full border bg-card text-foreground shadow-sm hover:bg-muted">
          <ArrowDown />
        </IconButton>
      )}
    </div>
    {footer}
  </>;
}
