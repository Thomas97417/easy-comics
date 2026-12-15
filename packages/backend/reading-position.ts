type Position = { index: number; mode: "page" | "spread" | "scroll"; zoom: number };

export function showsLastPage({ index, mode }: Position, count: number) {
  const size = mode === "spread" ? 2 : 1;
  return index < count && Math.floor(index / size) === Math.floor((count - 1) / size);
}

// Les anciens marque-pages ne précisaient pas si le bas de la planche était visible.
export function legacyFullPage(position: Position) {
  return position.mode !== "scroll" && position.zoom <= 100;
}

type Completion = { completedThrough?: number | null; nextWasAvailable?: boolean };

export function completionAfterRead(
  previous: Completion | null | undefined,
  chapter: number | undefined,
  reachedEnd: boolean,
  hasNext: boolean,
) {
  // Une relecture conserve le chapitre à reprendre et le statut de la suite.
  if (previous?.completedThrough && (chapter ?? 0) <= previous.completedThrough) {
    return { completedThrough: previous.completedThrough, nextWasAvailable: previous.nextWasAvailable };
  }
  return {
    completedThrough: reachedEnd && chapter ? chapter : null,
    nextWasAvailable: reachedEnd && hasNext,
  };
}

export function resumePosition(
  { index, y }: { index: number; y: number },
  completedThrough: number | undefined,
  nextWasAvailable: boolean | undefined,
) {
  return {
    completedThrough,
    index: completedThrough ? 0 : index,
    pageOffset: completedThrough ? 0 : y,
    isNewChapter: !!completedThrough && !nextWasAvailable,
  };
}
