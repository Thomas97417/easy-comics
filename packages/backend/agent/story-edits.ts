import { z } from "zod";
import { cardText, maxCardText } from "../story-content";
import { connect, nextBeat, patchBeat, sequenceLinks } from "../story-graph";
import { beatTypes, colorNames, maxLinks, maxThreads, plotSchema, relations, threadColors, type Beat, type StoryPlan } from "../story-plan";
import { sha256 } from "../storage/signature";
import { proposalErrors } from "./proposal-errors";

const id = z.string().min(1).max(100);
export const storyScope = z.enum(["series", "chapter"]);
export const storyEdit = z.strictObject({
  scope: storyScope,
  independent: z.boolean().optional(),
  summary: z.string().trim().min(1).max(60000).optional(),
  threads: z.array(z.strictObject({ id, name: z.string().trim().min(1).max(80), color: z.enum(threadColors) })).max(maxThreads),
  nodes: z.array(z.strictObject({
    id, thread: id.optional(), type: z.enum(beatTypes).optional(),
    title: z.string().trim().min(1).max(140).optional(), body: z.string().max(maxCardText).optional(),
    character: z.string().max(120).optional(), chapter: z.number().int().min(0).max(9999).optional(),
    pageId: z.string().max(200).optional(), seriesBeatId: z.string().max(100).optional(),
  })).max(40),
  links: z.array(z.strictObject({ from: id, to: id, relation: z.enum(relations) })).max(maxLinks),
});

export type StoryScope = z.infer<typeof storyScope>;
export type StoryEdit = z.infer<typeof storyEdit>;
export type StoryRow = {
  kind: "summary" | "thread" | "node" | "link" | "reference" | "chapter";
  label: string; before?: string; after: string; node?: string; plainText?: boolean;
};
type Sources = { pages: { id: string; name: string }[]; series?: StoryPlan; chapterNumber?: number };
type Keys = [string, string][];
export type ChapterDestination = {
  number: number; source: number; action: "open" | "create" | "auto"; title?: string; draftKey: string;
  confirmed?: string;
};
export type BoardProposal = {
  scope: StoryScope; edit: StoryEdit; keys: Keys; rows: StoryRow[]; base: string; result: string;
  destination?: ChapterDestination;
};

// Validation et application utilisent les mêmes règles et les mêmes identifiants,
// même après la réouverture du chapitre ou le changement d'onglet.
function changeBoard(source: StoryPlan, edit: StoryEdit, keys: Keys, refs: Sources, destination?: ChapterDestination) {
  let plan = source;
  const rows: StoryRow[] = [];
  if (destination) {
    const verb = destination.action === "create" ? "Créer" : destination.action === "open" ? "Ouvrir" : "Ouvrir ou créer";
    rows.push({ kind: "chapter", label: verb + " dans l’atelier",
      after: ["Chapitre " + destination.number, destination.title].filter(Boolean).join(" · ") });
  }
  const aliases = new Map(keys);
  const resolve = (key: string) => aliases.get(key) ?? key;
  const used = new Set<string>();
  function created(key: string, exists: boolean) {
    if (used.has(key)) throw new Error(proposalErrors.duplicate);
    used.add(key);
    if (exists === aliases.has(key)) throw new Error(proposalErrors.id);
    return !exists;
  }
  if (edit.summary !== undefined && edit.summary !== plan.summary) {
    rows.push({ kind: "summary", label: edit.scope === "series" ? "Résumé de l’intrigue" : "Scénario du chapitre",
      before: plan.summary, after: edit.summary });
    plan = { ...plan, summary: edit.summary };
  }
  for (const thread of edit.threads) {
    const id = resolve(thread.id);
    const previous = plan.threads.find(t => t.id === id);
    const add = created(thread.id, !!previous);
    if (previous?.name === thread.name && previous.color === thread.color) continue;
    const next = { ...thread, id };
    plan = { ...plan, threads: add ? [...plan.threads, next] : plan.threads.map(t => t === previous ? next : t) };
    rows.push({ kind: "thread", label: add ? "Nouveau fil" : "Fil modifié", before: previous && previous.name + " · " + colorNames[previous.color],
      after: next.name + " · " + colorNames[next.color] });
  }

  function describe(b: Beat) {
    const page = b.pageId && refs.pages.findIndex(p => p.id === b.pageId);
    const origin = b.seriesBeatId && refs.series?.beats.find(s => s.id === b.seriesBeatId);
    return [[b.type, b.title, b.character, plan.threads.find(t => t.id === b.thread)?.name,
      b.chapter && "Chapitre " + b.chapter, typeof page === "number" && page >= 0 && "Page " + (page + 1),
      origin && "Série · " + (origin.title || origin.type)].filter(Boolean).join(" · "), cardText(b.body)].filter(Boolean).join("\n");
  }
  for (const node of edit.nodes) {
    const id = resolve(node.id);
    const previous = plan.beats.find(b => b.id === id);
    const add = created(node.id, !!previous);
    if (add && !node.title) throw new Error(proposalErrors.title);
    if (edit.scope === "series" ? node.pageId !== undefined || node.seriesBeatId !== undefined : node.chapter !== undefined)
      throw new Error(proposalErrors.scope);
    const { id: _key, thread, body, chapter, pageId, seriesBeatId, ...fields } = node;
    const patch: Partial<Beat> = { ...fields, id };
    if (thread) patch.thread = resolve(thread);
    if (chapter !== undefined) patch.chapter = chapter || undefined;
    if (pageId !== undefined) {
      if (pageId && !refs.pages.some(p => p.id === pageId)) throw new Error(proposalErrors.page);
      patch.pageId = pageId || undefined;
    }
    if (seriesBeatId !== undefined) {
      const idea = refs.series?.beats.find(b => b.id === seriesBeatId);
      if (seriesBeatId && (!idea || (idea.chapter && refs.chapterNumber && idea.chapter !== refs.chapterNumber)))
        throw new Error(proposalErrors.origin);
      patch.seriesBeatId = seriesBeatId || undefined;
    }
    // Ne jamais aplatir un corps de carte riche renvoyé tel quel par le modèle.
    if (body !== undefined && (!previous || cardText(previous.body) !== body)) patch.body = body;
    const beat = previous ? { ...previous, ...patch } : nextBeat(plan, undefined, patch);
    if (!plan.threads.some(t => t.id === beat.thread)) throw new Error(proposalErrors.thread);
    if (previous && Object.entries(patch).every(([key, value]) => previous[key as keyof Beat] === value)) continue;
    rows.push({ kind: "node", label: add ? "Nouvelle carte" : "Carte modifiée", before: previous && describe(previous),
      after: describe(beat), node: id, plainText: previous && typeof previous.body !== "string" && patch.body !== undefined });
    plan = previous ? patchBeat(plan, id, patch) : { ...plan, beats: [...plan.beats, beat] };
  }
  const pairs = new Set<string>();
  for (const link of edit.links) {
    const from = resolve(link.from), to = resolve(link.to);
    const a = plan.beats.find(b => b.id === from), b = plan.beats.find(b => b.id === to);
    const key = JSON.stringify([from, to]);
    if (!a || !b) throw new Error(proposalErrors.endpoint);
    if (a === b) throw new Error(proposalErrors.loop);
    if (pairs.has(key)) throw new Error(proposalErrors.duplicateLink);
    pairs.add(key);
    const previous = plan.links.find(l => l.from === from && l.to === to);
    if (previous?.relation === link.relation) continue;
    const describeLink = (relation: string) => (a.title || a.type) + " → " + relation + " → " + (b.title || b.type);
    rows.push({ kind: "link", label: previous ? "Lien modifié" : "Nouveau lien", node: from,
      before: previous && describeLink(previous.relation), after: describeLink(link.relation) });
    plan = connect(plan, { from, to, relation: link.relation });
  }
  if (!rows.length) throw new Error(proposalErrors.unchanged);
  if (!plotSchema.safeParse(plan).success || (edit.scope === "series" && new TextEncoder().encode(JSON.stringify(plan)).length > 500_000))
    throw new Error(proposalErrors.capacity);
  return { plan, rows };
}

export function boardFingerprint(plan: StoryPlan) {
  return sha256(JSON.stringify(plotSchema.parse(plan)));
}

export async function proposeBoard(plan: StoryPlan, edit: StoryEdit, refs: Sources, destination?: ChapterDestination): Promise<BoardProposal> {
  // Matérialiser les liens avant la prévisualisation et la vérification.
  // Une proposition déjà envoyée reste strictement celle qui a été relue.
  if (!edit.independent && !edit.links.length) {
    const created = edit.nodes.filter(node => node.id.startsWith("new:"));
    edit = { ...edit, links: sequenceLinks(created, plan.threads[0].id) };
  }
  const keys: Keys = [...edit.threads, ...edit.nodes].filter(t => t.id.startsWith("new:")).map(t => [t.id, crypto.randomUUID()]);
  const { rows, plan: next } = changeBoard(plan, edit, keys, refs, destination);
  return { scope: edit.scope, edit, keys, rows, base: await boardFingerprint(plan), result: await boardFingerprint(next), destination };
}

export async function applyBoard(plan: StoryPlan, proposal: BoardProposal, refs: Sources) {
  const fingerprint = await boardFingerprint(plan);
  if (fingerprint === proposal.result) return plan;
  if (fingerprint !== proposal.base) throw new Error("La trame a changé. Demande à l’agent une proposition à jour.");
  const next = changeBoard(plan, proposal.edit, proposal.keys, refs, proposal.destination);
  if (next.rows.some((row, i) => row.before !== proposal.rows[i]?.before || row.after !== proposal.rows[i]?.after) ||
      await boardFingerprint(next.plan) !== proposal.result)
    throw new Error("Les repères de la trame ont changé. Vérifie les cartes et les pages liées.");
  return next.plan;
}
