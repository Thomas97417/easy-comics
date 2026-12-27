"use node";
import { parsePartialJSON, type ChatMiddleware } from "@tanstack/ai";
import { studioToolNames, type PlanningUsage } from "../../agent/activity";
import { draftProgress } from "../../agent/activity-details";
import { withoutPlanIntro } from "./openrouter";
import { publicCreativeNote } from "./planSchema";

type Chunk = Parameters<NonNullable<ChatMiddleware["onChunk"]>>[1];
type Preview = Pick<PlanningUsage, "draft" | "preparingTool"> & { partial: string };

// Each model call owns one buffer. Only the public note and aggregates leave
// the worker. Native structured output may stream outside accumulatedContent.
export function planStream() {
  let text = "";
  let nextUpdate = 0;
  let updates = 0;
  let preview: Preview = { partial: "" };

  function read(chunk: Chunk, accumulated: string, initial: boolean) {
    if (chunk.type === "TOOL_CALL_START" && initial && !preview.preparingTool) {
      // An expensive proposal can take a long time to write. Announce the
      // invocation here, but only onBeforeToolCall records an actual operation.
      const preparingTool = studioToolNames.find(name => name === chunk.toolCallName);
      if (!preparingTool) return false;
      preview = { partial: "", preparingTool };
      return true;
    }
    if (preview.preparingTool) return false;
    if (chunk.type === "TEXT_MESSAGE_CONTENT") {
      text = chunk.delta ? text + chunk.delta : accumulated;
      if (Date.now() < nextUpdate || updates >= 90) return false;
    } else if (chunk.type !== "TEXT_MESSAGE_END") return false;

    // Sample more sparsely during long compositions. Always process the tail.
    nextUpdate = Date.now() + (updates < 15 ? 450 : updates < 40 ? 1500 : 4000);
    const data = parsePartialJSON(withoutPlanIntro(text).replace(/^```(?:json)?\s*/i, ""));
    if (!data || typeof data !== "object" || Array.isArray(data)) return false;
    const partial = publicCreativeNote(data.creativeNote) ??
      (initial && typeof data.message === "string" ? data.message.slice(0, 4000) : "");
    const draft = draftProgress(data.commands);
    if (partial === preview.partial && draft?.kind === preview.draft?.kind && draft?.detail === preview.draft?.detail)
      return false;
    preview = { partial, draft };
    updates++;
    return true;
  }
  return { read, get current() { return preview; } };
}
