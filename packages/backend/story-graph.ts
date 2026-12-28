import type { Beat, StoryLink, StoryPlan } from "./story-plan";

export const cardWidth = 212;
export const cardHeight = 134;
export const gapX = 104, gapY = 68;
export const stepX = cardWidth + gapX;
export const stepY = cardHeight + gapY;

export function cardBox({ x, y, width = cardWidth, height = cardHeight }: Pick<Beat, "x" | "y" | "width" | "height">) {
  return { x, y, width, height };
}

export function nextBeat(plan: StoryPlan, source?: Beat, patch: Partial<Beat> = {}): Beat {
  const thread = patch.thread ?? source?.thread ?? plan.threads[0].id;
  const lane = plan.threads.findIndex(item => item.id === thread);
  const last = source ?? plan.beats.filter(item => item.thread === thread).sort((a, b) => b.x - a.x)[0];
  const x = last ? last.x + cardBox(last).width + gapX : 0;
  let y = last?.y ?? lane * stepY;
  const occupied = plan.beats.map(cardBox).filter(b => x < b.x + b.width + 20 && x + cardWidth + 20 > b.x);
  for (const box of occupied.sort((a, b) => a.y - b.y)) {
    if (y < box.y + box.height + 20 && y + cardHeight + 20 > box.y) y = box.y + box.height + gapY;
  }
  return { title: "", type: "Idée", body: "", character: "", x, y, thread, ...patch, id: patch.id ?? crypto.randomUUID() };
}

export function connect(plan: StoryPlan, link: StoryLink) {
  if (link.from === link.to || !plan.beats.some(b => b.id === link.from) || !plan.beats.some(b => b.id === link.to)) return plan;
  const previous = plan.links.find(l => l.from === link.from && l.to === link.to);
  if (previous?.relation === link.relation) return plan;
  return { ...plan, links: previous ? plan.links.map(l => l === previous ? link : l) : [...plan.links, link] };
}

// L’ordre de rédaction ne vaut qu’à l’intérieur d’un même fil.
export function sequenceLinks(cards: { id: string; thread?: string }[], mainThread: string) {
  const last = new Map<string, string>();
  const links: StoryLink[] = [];
  for (const { id, thread = mainThread } of cards) {
    const from = last.get(thread);
    if (from) links.push({ from, to: id, relation: "Puis" });
    last.set(thread, id);
  }
  return links;
}

export function removeBeat(plan: StoryPlan, id: string): StoryPlan {
  return { ...plan, beats: plan.beats.filter(b => b.id !== id), links: plan.links.filter(l => l.from !== id && l.to !== id) };
}

export function patchBeat(plan: StoryPlan, id: string, patch: Partial<Beat>) {
  return { ...plan, beats: plan.beats.map(b => b.id === id ? { ...b, ...patch } : b) };
}
