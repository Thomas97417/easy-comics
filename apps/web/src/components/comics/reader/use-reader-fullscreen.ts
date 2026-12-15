import { useEffect, useRef, useState } from "react";

export function useReaderFullscreen(chapterId: string) {
  const reader = useRef<HTMLElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);

  function toggleFullscreen() {
    const element = reader.current;
    if (!element) return;
    if (fullscreen) {
      if (document.fullscreenElement === element) void document.exitFullscreen();
      setFullscreen(false);
      return;
    }
    setIdle(false);
    setFullscreen(true);
    // Garder le lecteur sur toute la fenêtre si le navigateur refuse le plein écran natif.
    if (document.fullscreenEnabled && element.requestFullscreen) void element.requestFullscreen().catch(() => {});
  }

  useEffect(() => {
    if (!fullscreen) return;
    // En mode fenêtre, la tabulation doit également rester dans le lecteur.
    const outside = document.querySelectorAll<HTMLElement>(":is(#publication, footer):not([inert])");
    outside.forEach((node) => { node.inert = true; });
    return () => outside.forEach((node) => { node.inert = false; });
  }, [fullscreen, chapterId]);

  useEffect(() => {
    const element = reader.current;
    if (!fullscreen || !element) return;
    const sync = () => setFullscreen(document.fullscreenElement === element);
    let timer: number;
    function reveal() {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2500);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Tab") {
        window.clearTimeout(timer);
        setIdle(false);
      } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        setIdle(true);
      } else {
        reveal();
      }
    }
    reveal();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("pointermove", reveal);
    document.addEventListener("pointerdown", reveal);
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("pointermove", reveal);
      document.removeEventListener("pointerdown", reveal);
      document.removeEventListener("keydown", onKey);
    };
  }, [fullscreen]);

  return { reader, fullscreen, idle, toggleFullscreen };
}
