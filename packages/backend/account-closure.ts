// Seules les catégories explicitement cochées doivent être retirées.
export const closureHeader = "X-Trame-Closure";
export const retainAll = { projects: false, publications: false, comments: false };

export function closureSelection(request?: Request) {
  const header = request?.headers.get(closureHeader);
  if (!header) return retainAll;
  const selected = header.split(",").map(key => key.trim());
  if (selected.some(key => !Object.keys(retainAll).includes(key))) return null;
  return {
    projects: selected.includes("projects"),
    publications: selected.includes("publications"),
    comments: selected.includes("comments"),
  };
}
