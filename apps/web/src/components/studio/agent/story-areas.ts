import { BookOpen, Library, LibraryBig, Waypoints } from "lucide-react";
import type { StoryProposal } from "@my-better-t-app/backend/agent/story-references";

export const storyAreas = {
  collection: { title: "Créer une série", Icon: LibraryBig },
  series: { title: "Série", Icon: Waypoints },
  chapter: { title: "Chapitre", Icon: BookOpen },
  references: { title: "Références", Icon: Library },
};

export function proposalCount(proposal: StoryProposal) {
  const count = proposal.scope === "collection" ? proposal.members.length : proposal.rows.length;
  const unit = proposal.scope === "collection" ? "chapitre" : "changement";
  return `${count} ${unit}${count > 1 ? "s" : ""}`;
}
