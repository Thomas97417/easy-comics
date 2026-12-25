import { useContext, useEffect, useState } from "react";
import { isImageCommand } from "@my-better-t-app/backend/agent/commands";
import { correctedImages } from "@my-better-t-app/backend/agent/retouch";
import { drawingBlob } from "@/lib/comic/agent/files";
import { readAgentImage } from "@/lib/comic/agent/image-cache";
import { prepareCuts } from "@/lib/comic/agent/panels";
import { AgentImageSession } from "./image-session";
import type { Turn } from "./types";
import type { Proposal } from "./use-proposal";

type Version = { before: Proposal; key: string; images?: ReadonlyMap<string, Blob>; error?: string };

// Keep A and its cache intact. Image numbers refer to the full approved plan,
// even if a subset of its layers is currently visible.
export function useCorrectedImages(before?: Proposal, turn?: Turn) {
  const session = useContext(AgentImageSession);
  const [version, setVersion] = useState<Version>();
  const files = turn?.direction?.issues?.some(issue => issue.replacement) ? correctedImages(turn) : [];
  const key = files.join("/");
  useEffect(() => {
    if (!before || !key || !turn?.plan) {
      setVersion(undefined);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const commands: Proposal["plan"]["commands"] = JSON.parse(turn.plan).commands;
    const images = new Map(before.images);
    async function prepare(proposal: Proposal, current: Turn) {
      for (const [index, command] of commands.filter(isImageCommand).entries()) {
        if (files[index] === current.outputs[index] || !images.has(command.id)) continue;
        const blob = await readAgentImage(session, proposal.draftKey, files[index], signal);
        images.set(command.id, await drawingBlob(blob));
        signal.throwIfAborted();
      }
      if (commands.some(c => c.tool === "cutPanel")) await prepareCuts(proposal.base, proposal.plan, images);
    }
    void prepare(before, turn).then(() => {
      if (!signal.aborted) setVersion({ before, key, images });
    }).catch(() => {
      if (!signal.aborted) setVersion({ before, key, error: "Retouche indisponible. Le dessin initial reste accessible." });
    });
    return () => controller.abort();
  }, [before, key, session, turn?.plan]);
  if (!key) return { images: before?.images, error: undefined };
  return version?.key === key && version.before === before ? version : { images: undefined, error: undefined };
}
