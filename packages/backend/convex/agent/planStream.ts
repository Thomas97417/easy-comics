"use node";
import { parsePartialJSON, type ChatMiddleware } from "@tanstack/ai";
import { studioToolNames, type PlanningUsage } from "../../agent/activity";
import { draftProgress, previewText } from "../../agent/activity-details";
import { withoutPlanIntro } from "./openrouter";
import { publicCreativeNote } from "./planSchema";
import type { writingStream } from "./writingStream";

type Chunk = Parameters<NonNullable<ChatMiddleware["onChunk"]>>[1];
type Preview = Pick<PlanningUsage, "draft" | "preparingTool" | "liveNote"> & { partial: string };

// The response and creative note are separate fields in the same JSON stream.
// Native structured output may stream outside accumulatedContent.
export function planStream(writing: ReturnType<typeof writingStream>, partial = "") {
  let text = "";
  let nextUpdate = 0;
  let preview: Preview = { partial };

  function read(chunk: Chunk, accumulated: string, initial: boolean) {
    if (chunk.type === "TOOL_CALL_START" && initial) {
      // An expensive proposal can take a long time to write. Announce the
      // invocation here, but only onBeforeToolCall records an actual operation.
      const preparingTool = studioToolNames.find(name => name === chunk.toolCallName);
      if (!preparingTool) return false;
      writing.start(chunk.toolCallId, preparingTool);
      if (preparingTool === preview.preparingTool) return false;
      preview = { partial: "", preparingTool };
      return true;
    }
    if (initial && chunk.type === "TOOL_CALL_ARGS")
      return writing.read(chunk.toolCallId, chunk.delta, false);
    if (initial && chunk.type === "TOOL_CALL_END")
      return writing.read(chunk.toolCallId, "", true, chunk.input);
    if (preview.preparingTool) return false;
    if (chunk.type === "TEXT_MESSAGE_CONTENT") {
      text = chunk.delta ? text + chunk.delta : accumulated;
      if (Date.now() < nextUpdate) return false;
    } else if (chunk.type !== "TEXT_MESSAGE_END") return false;

    // Batch deltas rather than persisting every token. Always process the tail.
    const data = parsePartialJSON(withoutPlanIntro(text).replace(/^```(?:json)?\s*/i, ""));
    if (!data || typeof data !== "object" || Array.isArray(data)) return false;
    const liveNote = publicCreativeNote(previewText(data.creativeNote));
    const partial = previewText(data.message, 4000);
    const draft = draftProgress(data.commands);
    if (draft || partial || liveNote) nextUpdate = Date.now() + (draft ? 500 : 200);
    if (partial === preview.partial && liveNote === preview.liveNote &&
        draft?.kind === preview.draft?.kind && draft?.detail === preview.draft?.detail)
      return false;
    preview = { partial, liveNote, draft };
    return true;
  }
  return { read, get current() { return { ...preview, writing: writing.groups }; } };
}
