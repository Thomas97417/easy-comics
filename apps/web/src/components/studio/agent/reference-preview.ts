import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Memory, Story } from "@/lib/comic/agent/narrative";
import type { Sharing } from "../script/agent-context";
import type { Card, Conversation } from "./types";

export type PreviousEpisodes = FunctionReturnType<typeof api.comicSeries.previousEpisodes>;

export type ReferenceSources = {
  selected: boolean;
  title: string;
  draftKey: string;
  series?: Conversation["series"];
  guide?: Card;
  cards: Card[];
  activeCards: Card[];
  onCardChange: (card: Card, enabled: boolean) => void;
  selection?: Blob | string;
  story: Story;
  memory: Memory;
  includeMemory: boolean;
  onMemoryChange: (enabled: boolean) => void;
  sharing: Sharing;
  extraImages: number;
};

export type ReferencePreview = ReferenceSources & {
  busy?: boolean;
  pageName: string;
  request: string;
  annotationCount: number;
  files: string[];
  plan: ReturnType<Sharing["read"]>;
  recap?: {
    previous: NonNullable<PreviousEpisodes>;
    enabled: boolean;
    available: boolean;
    onChange: (enabled: boolean) => void;
  };
};
