import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ComicEditor } from "@/hooks/use-comic-editor";

export type Turn = FunctionReturnType<typeof api.agent.studio.messages>["page"][number];
export type Conversation = FunctionReturnType<typeof api.agent.studio.get> & {
  turns: Turn[];
  loadEarlier?: () => void;
  loadingEarlier: boolean;
};
export type Card = Conversation["cards"][number];

export type AgentProps = {
  editor: ComicEditor;
  visible: boolean;
  canvas: HTMLDivElement | null;
  reviewing: (active: boolean) => void;
  closePanel: () => void;
};
