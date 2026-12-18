import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { DirectProvider } from "@my-better-t-app/backend/agent/models";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Comic, ComicPage } from "@/lib/comic/model";
import type { RenderReview } from "@/lib/comic/agent/composition/render";

export type Turn = FunctionReturnType<typeof api.agent.studio.messages>["page"][number];
export type ConversationSummary = FunctionReturnType<typeof api.agent.studio.conversations>[number];
export type ConversationKey = ConversationSummary["conversationKey"];
export type PendingProposal = NonNullable<ConversationSummary["proposal"]> & { conversationKey: ConversationKey };
export type PendingPages = { modified: ReadonlySet<string>; added: ComicPage[] };
export type Conversation = FunctionReturnType<typeof api.agent.studio.get> & {
  turns: Turn[];
  loadEarlier?: () => void;
  loadingEarlier: boolean;
};
export type Card = Conversation["cards"][number];
export type ComposerAttachment = { kind: "image"; file: File } | { kind: "page"; page: ComicPage };
export type OpenConnections = (provider?: DirectProvider) => void;

export type ProposalReview = {
  comparing?: boolean;
  comparison?: { selected: boolean; choose: (after: boolean) => void };
  checks?: ReadonlyMap<string, RenderReview>;
  id: Turn["_id"];
  base: Comic;
  pages: ComicPage[];
  sequences?: ComicPage[];
  pageIds: ReadonlyMap<string, string>;
  modifiedLayers: { pageId: string; ids: ReadonlySet<string> };
  visible: boolean;
  changed: boolean;
  apply: (pageId?: string) => void;
  inspect?: () => void;
  show: () => void;
  hide: () => void;
};

export type RegisterReview = (review: ProposalReview) => () => void;

export type AgentProps = {
  editor: ComicEditor;
  visible: boolean;
  registerReview?: RegisterReview;
  reviewPageId?: string;
  closePanel: () => void;
};
