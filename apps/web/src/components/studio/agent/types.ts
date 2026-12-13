import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";

export type Turn = FunctionReturnType<typeof api.agent.studio.messages>["page"][number];
export type ConversationSummary = FunctionReturnType<typeof api.agent.studio.conversations>[number];
export type ConversationKey = ConversationSummary["conversationKey"];
export type Conversation = FunctionReturnType<typeof api.agent.studio.get> & {
  turns: Turn[];
  loadEarlier?: () => void;
  loadingEarlier: boolean;
};
export type Card = Conversation["cards"][number];
export type ComposerAttachment = { kind: "image"; file: File } | { kind: "page"; page: ComicPage };

export type AgentProps = {
  editor: ComicEditor;
  visible: boolean;
  canvas: HTMLDivElement | null;
  reviewing: (active: boolean) => void;
  closePanel: () => void;
};
