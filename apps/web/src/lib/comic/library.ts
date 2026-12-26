export const libraryViews = [
  "en-cours", "nouveautes", "plus-tard", "terminees", "favoris", "suivies", "historique", "collections",
] as const;

export type LibraryView = typeof libraryViews[number];
export type LibrarySearch = { vue?: LibraryView; collection?: string };

export function librarySearch({ vue, collection }: Record<string, unknown>): LibrarySearch {
  const view = libraryViews.find(key => key === vue);
  if (!view) return {};
  if (view === "collections" && typeof collection === "string" && collection.length <= 64) {
    return { vue: view, collection };
  }
  return { vue: view };
}
