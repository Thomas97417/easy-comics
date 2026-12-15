type Position = { index: number; mode: "page" | "spread" | "scroll"; zoom: number };

export function showsLastPage({ index, mode }: Position, count: number) {
  const size = mode === "spread" ? 2 : 1;
  return index < count && Math.floor(index / size) === Math.floor((count - 1) / size);
}

// Les anciens marque-pages ne précisaient pas si le bas de la planche était visible.
export function legacyFullPage(position: Position) {
  return position.mode !== "scroll" && position.zoom <= 100;
}

export function completionAfterRead(previous: number | null | undefined, chapter: number | undefined, reachedEnd: boolean) {
  // Relire un ancien chapitre ne doit pas faire revenir une série à jour.
  if (previous && (chapter ?? 0) <= previous) return previous;
  return reachedEnd && chapter ? chapter : null;
}
