// A blank line explicitly separates the replies. For existing dialogue prefer
// a sentence or a line break near the middle, without rewriting the layer.
export function splitDialogue(text: string, separator?: number): [string, string] {
  if (separator !== undefined && text.startsWith("\n\n", separator)) {
    return [text.slice(0, separator), text.slice(separator + 2)];
  }
  const blank = /\r?\n[ \t]*\r?\n/.exec(text);
  if (blank) return [text.slice(0, blank.index), text.slice(blank.index + blank[0].length)];
  let best = Infinity;
  let pair: [string, string] = [text, ""];
  for (const gap of text.matchAll(/(?<![«“(])[ \t\r\n]+(?![!?;:.,%…»”)])/gu)) {
    const start = gap.index;
    const end = start + gap[0].length;
    if (!start || end === text.length) continue;
    const boundary = gap[0].includes("\n") || /[.!?…]/.test(text[start - 1]);
    const cost = Math.abs(start + end - text.length) / text.length + (boundary ? 0 : 0.45);
    if (cost < best) {
      best = cost;
      pair = [text.slice(0, start), text.slice(end)];
    }
  }
  return pair;
}

export function joinDialogue(first: string, second: string) {
  return { text: first + "\n\n" + second, dialogueBreak: first.length };
}
