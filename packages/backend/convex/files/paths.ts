import type { Id } from "../_generated/dataModel";

function segment(value: string) {
  if (!value) throw new Error("Identifiant de dossier vide.");
  return value.replace(/[^a-zA-Z0-9-]/gu, char => "_" + char.codePointAt(0)!.toString(16) + "_");
}

export const folders = {
  project: (owner: string, id: Id<"comicProjects">) => `projects/${segment(owner)}/${segment(id)}`,
  publication: (id: Id<"publications">) => `publications/${segment(id)}`,
  series: (id: Id<"series">) => `publications/series/${segment(id)}`,
  catalog: (id: Id<"publications"> | Id<"series">) => `thumbnails/catalog/${segment(id)}`,
  projectThumbnail: "thumbnails/projects",
  avatar: (id: Id<"creators">) => `avatars/${segment(id)}/thumbnails`,
  agent: (owner: string) => `agent/${segment(owner)}`,
  upload: (owner: string) => `uploads/${segment(owner)}`,
  staging: "staging",
};

export function objectKey(folder: string) {
  return `${folder}/${crypto.randomUUID()}`;
}
