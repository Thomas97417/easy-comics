import { fileId } from "../files/model";
import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";
import { operation, planningUsage, storyArea } from "../../agent/activity";
import { seriesMember } from "../../agent/story-series";
import { annotation } from "../../agent/annotations";
import { turnCosts } from "../../agent/costs";
import { reservation } from "../billing/tables";

export const scope = { ownerId: v.string(), draftKey: v.string() };
export const conversationKey = v.optional(v.string());
export const conversationArgs = { draftKey: v.string(), conversationKey };
const link = v.object({ alias: v.string(), id: v.string() });
export const appliedLinks = v.object({ pages: v.array(link), layers: v.array(link) });
export const directProvider = v.union(v.literal("gemini"), v.literal("openai"));
export const agentProvider = v.union(v.literal("openrouter"), directProvider);
export const directKeyPreview = v.union(
  v.object({ prefix: v.string(), suffix: v.string(), maskedLength: v.optional(v.number()) }),
  v.null(),
);
export const settings = v.object({
  direct: v.boolean(),
  director: v.optional(v.boolean()),
  includeMemory: v.optional(v.boolean()),
  includeStoryPlan: v.optional(v.boolean()),
  chatModel: v.string(),
  imageModel: v.string(),
  dictation: v.optional(v.union(v.literal("auto"), v.literal("browser"), agentProvider)),
});
// Historical threads and turns can still contain a role. Keep it out of the API and new turns.
const storedSettings = settings.extend({
  role: v.optional(v.union(v.literal("general"), v.literal("writer"), v.literal("illustrator"), v.literal("lettering"))),
});
export function currentSettings({ role: _legacy, ...options }: Infer<typeof storedSettings>) {
  return options;
}

const visualCard = {
  kind: v.union(v.literal("style"), v.literal("character")),
  name: v.string(),
  description: v.string(),
  image: v.optional(v.id("agentFiles")),
};
export const card = { ...visualCard, kind: v.union(visualCard.kind, v.literal("story")) };
export const cardId = v.union(v.id("agentCards"), v.id("seriesNotes"));
export const cardScope = { draftKey: v.string(), seriesId: v.optional(v.string()) };
const chapterDirectory = v.object({
  published: v.number(), drafts: v.array(v.number()), complete: v.boolean(),
  members: v.optional(v.array(seriesMember)), attach: v.optional(v.boolean()),
});
export const storyInput = v.object({
  series: v.optional(v.string()), chapter: v.optional(v.string()), chapterNumber: v.optional(v.number()),
  chapters: v.optional(chapterDirectory),
});
export { storyArea };
export const storyProposal = v.object({
  scope: storyArea, data: v.string(),
  outcome: v.optional(v.union(v.literal("applied"), v.literal("dismissed"))),
});
export const references = {
  attachments: v.array(v.id("agentFiles")),
  referencePages: v.optional(v.array(v.object({ file: v.id("agentFiles"), name: v.string() }))),
  sources: v.array(v.object({ layerId: v.string(), file: v.id("agentFiles") })),
  // Read-only illustrations on other pages or in earlier proposals, indexed by annotation.
  annotationImages: v.optional(v.array(v.object({ index: v.number(), file: v.id("agentFiles") }))),
};
const narrativePage = {
  pageId: v.string(),
  fingerprint: v.string(),
  preview: v.optional(v.id("agentFiles")),
};
const narration = { excerpt: v.string(), illustrated: v.boolean() };
export const narrativeInput = v.object({ ...narrativePage, ...narration });
const memoryPage = v.object({ ...narrativePage, summary: v.optional(v.string()), corrected: v.optional(v.boolean()) });
export const narrativeNote = v.object({ page: v.number(), summary: v.string() });
// Only a fully validated, cumulative draft can become a resume point. It is
// never a published plan, an approval, or part of the conversation history.
export const planningDraft = v.object({
  plan: v.string(),
  nextStep: v.union(v.literal("continue"), v.literal("lettering"), v.literal("graphics"), v.literal("effects"), v.literal("sounds")),
  notes: v.optional(v.array(narrativeNote)),
  title: v.optional(v.string()),
});
export const continuityIssue = v.object({ image: v.number(), correction: v.string() });
export const directorRenders = {
  renders: v.array(v.id("agentFiles")), geometry: v.string(), warnings: v.boolean(),
};
// Cumulative, verified work for one phase. Never expose a partial alternative
// as a selectable composition, or a proposed repair as an authorized image.
export const directorCheckpoint = v.object({
  checks: v.array(v.object({ targets: v.array(v.number()), message: v.string() })),
  plan: v.optional(v.string()),
  issues: v.optional(v.array(continuityIssue)),
});
export const status = v.union(
  v.literal("planning"),
  v.literal("approval"),
  v.literal("drawing"),
  v.literal("ready"),
  v.literal("failed"),
  v.literal("applied"),
  v.literal("dismissed"),
  v.literal("answered"),
);
export const agentTables = {
  // Keep the two potentially large working copies out of paginated chat history.
  agentStoryBoards: defineTable({ ...scope, data: v.string() }).index("by_draft", ["ownerId", "draftKey"]),
  agentKeys: defineTable({
    ownerId: v.string(),
    sealed: v.optional(v.string()),
    keyHash: v.optional(v.string()),
    balanceRevision: v.optional(v.number()),
    pending: v.optional(v.object({ state: v.string(), verifier: v.string(), expires: v.number() })),
  }).index("by_owner", ["ownerId"]),
  agentProviderKeys: defineTable({
    ownerId: v.string(),
    provider: directProvider,
    sealed: v.string(),
    preview: v.optional(directKeyPreview),
  }).index("by_owner_provider", ["ownerId", "provider"]),
  agentThreads: defineTable({
    ...scope,
    conversationKey,
    // No selected secondary thread means the main conversation, even before its first message.
    lastSelected: v.optional(v.literal(true)),
    archivedAt: v.optional(v.number()),
    title: v.optional(v.string()),
    pendingTitleFor: v.optional(v.id("agentTurns")),
    // null keeps a project-wide conversation out of individual page groups.
    pageId: v.optional(v.union(v.string(), v.null())),
    lastMessageAt: v.optional(v.number()),
    settings: storedSettings,
    disabledCardIds: v.optional(v.array(cardId)),
    active: v.optional(v.id("agentTurns")),
    working: v.optional(v.boolean()),
    readPendingId: v.optional(v.string()),
    completion: v.optional(v.object({
      id: v.string(),
      status: v.union(v.literal("approval"), v.literal("ready"), v.literal("answered"), v.literal("failed")),
      unread: v.boolean(),
      at: v.optional(v.number()),
      notificationId: v.optional(v.id("comicNotifications")),
    })),
  })
    .index("by_draft", ["ownerId", "draftKey"])
    .index("by_conversation", ["ownerId", "draftKey", "conversationKey"])
    .index("by_selection", ["ownerId", "draftKey", "lastSelected"])
    .index("by_owner_and_completion", ["ownerId", "completion.at"]),
  agentCards: defineTable({
    ...scope,
    ...card,
    // Absent on pre-sharing cards. null denotes a standalone project.
    seriesId: v.optional(v.union(v.id("series"), v.null())),
    enabled: v.optional(v.boolean()), // Legacy project preference for threads without their own selection.
  }).index("by_draft", ["ownerId", "draftKey"])
    .index("by_image", ["image"])
    .index("by_series", ["ownerId", "seriesId", "kind"]),
  agentMemories: defineTable({ ...scope, pages: v.array(memoryPage) }).index("by_draft", ["ownerId", "draftKey"]),
  agentFiles: defineTable({ ...scope, storage: fileId, pending: v.optional(v.boolean()) })
    .index("by_owner", ["ownerId"])
    .index("by_draft", ["ownerId", "draftKey"]),
  // Only superseded attempts live here. Their number is unbounded, unlike the steps of one plan.
  agentAttempts: defineTable({
    ...scope, turnId: v.id("agentTurns"), image: v.number(), number: v.number(),
    model: v.string(), error: v.optional(v.string()), planningUsage: v.optional(planningUsage),
    operations: v.optional(v.array(operation)), activity: v.optional(v.array(v.string())),
  }).index("by_draft", ["ownerId", "draftKey", "turnId", "image"]),
  // One turn is the user's message, the agent's response and the durable execution record.
  agentTurns: defineTable({
    ...scope,
    conversationKey,
    ...references,
    // Approval replaces sources with the inputs needed by the image model.
    messageSources: v.optional(references.sources),
    narrative: v.optional(v.array(memoryPage.extend({ page: v.number(), ...narration }))),
    requestId: v.string(),
    settings: storedSettings,
    text: v.string(),
    annotations: v.optional(v.array(annotation)),
    revisionOf: v.optional(v.id("agentTurns")),
    replayedFrom: v.optional(v.id("agentTurns")),
    directorCheckpoint: v.optional(directorCheckpoint),
    directorCalling: v.optional(v.literal(true)),
    direction: v.optional(v.object({
      stage: v.union(v.literal("looking"), v.literal("review"), v.literal("proposed"), v.literal("comparing"),
        v.literal("complete"), v.literal("failed"), v.literal("paused")),
      fingerprint: v.optional(v.string()), // An initial pause can precede the first render.
      afterFingerprint: v.optional(v.string()),
      comparisonWarnings: v.optional(v.literal(true)),
      savedStages: v.optional(v.number()),
      model: v.optional(v.string()),
      plan: v.optional(v.string()),
      critique: v.optional(v.string()),
      issues: v.optional(v.array(continuityIssue.extend({
        approved: v.optional(v.boolean()), replacement: v.optional(v.id("agentFiles")),
      }))),
      retouchError: v.optional(v.string()),
      verdict: v.optional(v.string()),
      preferAfter: v.optional(v.boolean()),
      appliedAfter: v.optional(v.boolean()),
      error: v.optional(v.string()),
    })),
    context: v.string(),
    cards: v.array(v.object({ ...visualCard, imageDraftKey: v.optional(v.string()) })),
    storyGuide: v.optional(v.string()),
    workspace: v.optional(v.object({
      seriesId: v.optional(v.id("series")), cardIds: v.array(cardId), chapterNumber: v.optional(v.number()),
      chapters: v.optional(chapterDirectory),
      series: v.optional(v.id("agentStoryBoards")), chapter: v.optional(v.id("agentStoryBoards")),
    })),
    storyProposals: v.optional(v.array(storyProposal)),
    status,
    plan: v.optional(v.string()),
    checkpoint: v.optional(planningDraft.extend({ stages: v.number(), operationCount: v.number() })),
    pauseRequested: v.optional(v.literal(true)),
    // Encrypted, single-use input for a tool follow-up or a repair. Cleared on pickup.
    pendingInput: v.optional(v.string()),
    excluded: v.optional(v.array(v.string())),
    links: v.optional(appliedLinks),
    partial: v.optional(v.string()),
    activity: v.optional(v.array(v.string())), // Historical planning labels.
    operations: v.optional(v.array(operation)),
    planningUsage: v.optional(planningUsage),
    // Index zero is the plan, then one entry per illustration in generation order.
    retries: v.optional(v.array(v.number())),
    calls: v.optional(v.number()),
    tokens: v.optional(v.number()),
    error: v.optional(v.string()),
    openRouterCompatibility: v.optional(v.boolean()), // Legacy turns only. Retries always retain the tools.
    outputs: v.array(v.id("agentFiles")),
    step: v.number(),
    running: v.boolean(),
    spent: v.number(),
    costs: v.optional(turnCosts),
    reservation: v.optional(reservation),
    imagePrice: v.optional(v.number()),
    costKnown: v.boolean(),
  })
    .index("by_draft", ["ownerId", "draftKey", "conversationKey"])
    .index("by_request", ["ownerId", "draftKey", "conversationKey", "requestId"]),
};
