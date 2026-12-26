import { useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isImageCommand } from "@my-better-t-app/backend/agent/commands";
import { pendingRetouch } from "@my-better-t-app/backend/agent/retouch";
import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { toast } from "@/components/ui/toast";
import { prepareCuts, selectionAfterCut } from "@/lib/comic/agent/panels";
import { compose } from "@/lib/comic/agent/compose";
import { compositionScope, useDirector, wantsDirection } from "./use-director";
import { prepareLettering, reviewComposition } from "@/lib/comic/agent/composition/review";
import { drawingBlob } from "@/lib/comic/agent/files";
import { readAgentImage } from "@/lib/comic/agent/image-cache";
import { AgentImageSession } from "./image-session";
import type { Comic } from "@/lib/comic/model";
import { watchDraft } from "@/lib/comic/storage";
import type { AgentProps, ProposalReview, Turn } from "./types";
import { useFinishTurn } from "./use-finish-turn";
import { usePlanReview } from "./use-plan-review";

export type Proposal = ReturnType<typeof reviewComposition> & {
  after?: boolean;
  base: Comic;
  draftKey: string;
  turn: Turn;
  plan: AgentPlan;
  images: ReadonlyMap<string, Blob>;
  changed: boolean;
  excluded?: string[];
};
type Application = { proposal: Proposal; pageId: string; notify: boolean };
type ProposalAction = "inspect" | "apply";
type Props = AgentProps & { selected?: boolean; claimCommit?: () => boolean };

function proposalError(error: unknown) {
  return error instanceof Error ? error.message : "Chargement de la proposition impossible.";
}

export function useProposal({
  editor, closePanel, registerReview, reviewPageId, visible, selected = true, claimCommit,
}: Props, active?: Turn) {
  const finish = useFinishTurn();
  const session = useContext(AgentImageSession);
  const { original: fullPlan, review, excluded } = usePlanReview(active);
  const project = useQuery(
    api.comicProjects.getMine,
    editor.cloud ? { projectId: editor.cloud.projectId } : "skip",
  );
  const origin = useRef<{ requestId: string; comic: Comic; revision?: number } | null>(null);
  const applied = useRef<string | null>(null);
  const applying = useRef<Application | null>(null);
  const [application, setApplication] = useState<Application>();
  const cache = useRef<{
    id: string; images: Map<string, Blob>; pageIds: Map<string, string>; layerIds: Map<string, string>;
  } | null>(null);
  const requested = useRef<{ id: Turn["_id"]; action: ProposalAction } | null>(null);
  const [preview, setPreview] = useState<Proposal>();
  const [view, setView] = useState<{ id: Turn["_id"]; visible: boolean }>();
  const [failure, setFailure] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const ready = active?.status === "ready" ? active._id : undefined;
  const retouching = active && pendingRetouch(active) ? active._id : undefined;
  const { draftKey } = editor;
  const cloudChanged = !!editor.cloud && project?.revision !== editor.cloud.revision;
  const available = !!ready && applied.current !== ready && application?.proposal.turn._id !== ready;
  const stored = available && preview?.draftKey === draftKey && preview.turn._id === ready &&
    preview.excluded === excluded ? preview : undefined;
  const { comic } = editor;
  const projection = useMemo<{ prepared?: Proposal; error?: string }>(() => {
    if (!selected || !stored || stored.base === comic) return { prepared: stored };
    try {
      const result = compose(comic, compositionScope(stored.turn), stored.plan, stored.images, false, stored);
      return { prepared: { ...stored, ...reviewComposition(stored.plan, result), base: comic, changed: true } };
    } catch (error) {
      return { error: proposalError(error) };
    }
  }, [comic, selected, stored]);
  const { prepared } = projection;
  const director = useDirector(selected ? prepared : undefined, active);
  const currentPreview = director.current;
  const viewPreference = view && view.id === ready ? view.visible : undefined;
  const showing = !!currentPreview && (viewPreference ?? visible);

  useEffect(
    () =>
      watchDraft(draftKey, () => {
        origin.current = null;
        setPreview((current) => current && { ...current, changed: true });
      }),
    [draftKey],
  );

  function commit(proposal: Proposal, notify = true, pageId = proposal.pages[0].id) {
    if (director.pending) return false;
    if (proposal.base !== editor.comic || applied.current === proposal.turn._id || applying.current) return false;
    if (claimCommit && !claimCommit()) return false;
    applying.current = { proposal, notify, pageId };
    setApplication(applying.current);
    editor.change((current) => (current === proposal.base ? proposal.comic : current));
    return true;
  }

  useEffect(() => {
    if (!application || applying.current !== application) return;
    applying.current = null;
    setApplication(undefined);
    const { proposal, notify, pageId } = application;
    if (!editor.hasSnapshot(proposal.comic)) {
      setPreview(proposal);
      if (notify) toast.info("Le brouillon a changé", "Vérifiez la proposition avant de la réappliquer.");
      return;
    }
    applied.current = proposal.turn._id;
    if (editor.draftKey === proposal.draftKey) {
      editor.selectPage(pageId);
      const selected = selectionAfterCut(proposal, pageId);
      if (selected) editor.selectAfterChange(selected, pageId);
    }
    setPreview(undefined);
    origin.current = null;
    if (notify) toast.success("Proposition appliquée", "Annuler rétablit la version précédente.");
    const pages = [...proposal.pageIds].flatMap(([alias, id]) => alias !== id ? [{ alias, id }] : []);
    const layers = [...proposal.layerIds].flatMap(([alias, id]) => alias.startsWith(":") ? [] : [{ alias, id }]);
    void finish({
      id: proposal.turn._id, applied: true,
      ...(proposal.turn.trace && (pages.length || layers.length) && { links: { pages, layers } }),
      ...(proposal.after && { after: true }),
      ...(proposal.excluded?.length && { excluded: proposal.excluded }),
    }).catch(() => {
      toast.error("Changements appliqués localement", "Le fil n’a pas pu être actualisé.");
    });
  }, [application, editor, finish]);

  const prepare = useEffectEvent(async (signal: AbortSignal, action?: ProposalAction) => {
    if (!active?.plan || !fullPlan || !review?.count || applying.current ||
      applied.current === active._id || (!action && stored)) return;
    const original = origin.current;
    if (
      !action && !selected &&
      (!active.settings.direct ||
        !original ||
        original.requestId !== active.requestId ||
        original.comic !== editor.comic ||
        document.visibilityState !== "visible")
    )
      return;
    setLoading(true);
    setFailure(undefined);
    try {
      const { plan } = review;
      if (cache.current?.id !== active._id)
        cache.current = { id: active._id, images: new Map(), pageIds: new Map(), layerIds: new Map() };
      const { images } = cache.current;
      const needed = new Set(plan.commands.filter(isImageCommand).map((c) => c.id));
      for (const [i, c] of fullPlan.commands.filter(isImageCommand).entries()) {
        signal.throwIfAborted();
        if (!needed.has(c.id) || images.has(c.id)) continue;
        const blob = await readAgentImage(session, draftKey, active.outputs[i], signal);
        images.set(c.id, await drawingBlob(blob));
      }
      if (plan.commands.some((command) => command.tool === "cutPanel")) {
        await prepareCuts(editor.comic, plan, images);
      }
      signal.throwIfAborted();
      const base = editor.comic;
      const result = compose(base, compositionScope(active), plan, images, false, cache.current);
      const pending = prepareLettering(plan, result);
      if (pending) await pending;
      if (!signal.aborted) show(active, plan, images, action, base, result);
    } catch (error) {
      if (!signal.aborted)
        setFailure(proposalError(error));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  });

  const show = useEffectEvent((turn: Turn, plan: AgentPlan, images: Map<string, Blob>, action: ProposalAction | undefined,
    base: Comic, initial: ReturnType<typeof compose>) => {
    if (turn._id !== ready || !turn.plan || applied.current === turn._id) return;
    const ids = cache.current;
    const result = reviewComposition(plan, base === editor.comic ? initial :
      compose(editor.comic, compositionScope(turn), plan, images, false, initial));
    result.pageIds.forEach((value, key) => ids?.pageIds.set(key, value));
    result.layerIds.forEach((value, key) => ids?.layerIds.set(key, value));
    const original = origin.current;
    const changed =
      !original ||
      original.requestId !== turn.requestId ||
      original.comic !== editor.comic ||
      original.revision !== editor.cloud?.revision ||
      cloudChanged;
    const proposal = { ...result, turn, plan, images, base: editor.comic, draftKey, changed, excluded };
    const automatic = !action && !excluded && turn.settings.direct && document.visibilityState === "visible";
    const warning = [...result.checks.values()].some(check => check.warnings.length);
    if (!wantsDirection(turn, plan) && !warning && !changed &&
      (action === "apply" || automatic) && commit(proposal, action === "apply" || visible)) {
      if (selected && action === "apply") closePanel();
      return;
    }
    setPreview(proposal);
    if (selected && action) {
      setView({ id: turn._id, visible: true });
      closePanel();
    }
  });

  const applyDirected = useEffectEvent(() => {
    if (!currentPreview || !director.eligible || director.pending || director.error || excluded || cloudChanged ||
      currentPreview.changed || !active?.settings.direct || active.direction?.stage !== "complete" || active.direction.issues?.length ||
      document.visibilityState !== "visible" || [...currentPreview.checks.values()].some(check => check.warnings.length)) return;
    commit(currentPreview, visible);
  });
  useEffect(() => { applyDirected(); }, [currentPreview, active?.direction?.stage]);

  useEffect(() => {
    const request = requested.current;
    requested.current = null;
    setFailure(undefined);
    setLoading(false);
    if (!ready) {
      // Reuse the exact original render and layer IDs when B arrives.
      if (retouching && cache.current?.id === retouching) return;
      cache.current = null;
      setPreview(undefined);
      return;
    }
    const controller = new AbortController();
    void prepare(controller.signal, request?.id === ready ? request.action : undefined);
    return () => controller.abort();
  }, [ready, retouching, attempt, draftKey, selected, excluded, session]);

  useEffect(() => {
    if (ready && showing && viewPreference === undefined) {
      setView({ id: ready, visible: true });
      closePanel();
    }
  }, [ready, showing, viewPreference, closePanel]);

  function request(action: ProposalAction) {
    if (!ready || !review?.count || loading || applied.current === ready) return;
    requested.current = { id: ready, action };
    setAttempt((n) => n + 1);
  }

  function showPreview() {
    if (!currentPreview) return request("inspect");
    setView({ id: currentPreview.turn._id, visible: true });
    closePanel();
  }

  function hidePreview() {
    if (ready) setView({ id: ready, visible: false });
  }

  function apply(pageId = reviewPageId) {
    if (director.pending) return;
    if (!currentPreview) return request("apply");
    const warning = active?.direction?.issues?.length || [...currentPreview.checks.values()].some(check => check.warnings.length);
    if (showing || (!director.error && !warning && !currentPreview.changed && !cloudChanged)) {
      if (commit(currentPreview, true, pageId)) closePanel();
    } else showPreview();
  }

  async function dismiss() {
    if (active) await finish({ id: active._id, applied: false });
  }

  const actions = useRef<Pick<ProposalReview, "apply" | "show" | "hide" | "inspect">>(null);
  useLayoutEffect(() => {
    actions.current = { apply, show: showPreview, hide: hidePreview, inspect: () => review?.setOpen(true) };
  });
  useLayoutEffect(() => {
    if (!currentPreview) return;
    return registerReview?.({
      id: currentPreview.turn._id,
      base: currentPreview.base,
      pages: currentPreview.pages,
      sequences: currentPreview.comic.webtoon ? currentPreview.comic.pages : undefined,
      pageIds: currentPreview.pageIds,
      modifiedLayers: currentPreview.modifiedLayers,
      checks: currentPreview.checks,
      comparing: director.pending,
      comparison: director.comparison && {
        selected: director.comparison.selected,
        choose: director.comparison.choose,
      },
      visible: showing,
      changed: currentPreview.changed || cloudChanged,
      inspect: () => actions.current?.inspect?.(),
      apply: (pageId) => actions.current?.apply(pageId),
      show: () => actions.current?.show(),
      hide: () => actions.current?.hide(),
    });
  }, [registerReview, currentPreview, showing, cloudChanged, director.pending, director.comparison?.selected]);

  return {
    origin,
    director,
    review,
    showPreview,
    needsPreview: !showing && (currentPreview?.changed || cloudChanged),
    working: active?.status === "planning" || active?.status === "drawing" || director.pending,
    dismiss,
    loading: loading || director.pending,
    failure: failure ?? projection.error,
    showing,
    togglePreview: showing ? hidePreview : showPreview,
    apply: available ? apply : undefined,
  };
}
