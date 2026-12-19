type Word = { text: string; last: boolean };
type Break = { index: number; cost: number; previous?: Break };

export function dialogueWords(text: string): Word[] {
  return text.split(/\r?\n/).flatMap((paragraph) => {
    // Keep unbreakable spaces, opening quotes and French punctuation with their word.
    const words = paragraph.trim().replace(/[ \t]+/g, " ").split(/(?<![«“(]) (?![!?;:.,%…»”)])/u);
    return words.map((text, index) => ({ text, last: index === words.length - 1 }));
  });
}

// Measure each distinct word once per font size. Prefix sums let us try
// other breaks without asking the canvas to shape every possible substring.
export function measureWords(words: Word[], context: CanvasRenderingContext2D) {
  const space = context.measureText(" ").width;
  const cache = new Map<string, number>();
  const offsets = [0];
  for (const { text } of words) {
    const advance = cache.get(text) ?? context.measureText(text).width;
    cache.set(text, advance);
    offsets.push(offsets[offsets.length - 1] + advance + space);
  }
  // Each row omits the space after its final word.
  return (start: number, end: number, rows = 1) => offsets[end] - offsets[start] - rows * space;
}

// Keep the cheapest way to reach each word. Weight squared slack by the row
// width so the text tapers along with the bubble.
export function balanceLines(words: Word[], widths: number[], measure: ReturnType<typeof measureWords>) {
  let starts = new Map<number, Break>([[0, { index: 0, cost: 0 }]]);
  let available = widths.reduce((sum, width) => sum + width, 0);
  for (const [row, width] of widths.entries()) {
    const next = new Map<number, Break>();
    const remaining = widths.length - row - 1;
    available -= width;
    for (const [start, previous] of starts) {
      for (let end = start + 1; end <= words.length - remaining; end++) {
        const used = measure(start, end);
        if (used > width) break;
        if (measure(end, words.length, remaining) <= available + 1e-6) {
          const cost = previous.cost + (width - used) ** 2 / width;
          if (cost < (next.get(end)?.cost ?? Infinity)) next.set(end, { index: end, cost, previous });
        }
        if (words[end - 1].last) break;
      }
    }
    if (!next.size) return;
    starts = next;
  }
  let end = starts.get(words.length);
  if (!end) return;
  const lines: string[] = [];
  while (end?.previous) {
    lines.push(words.slice(end.previous.index, end.index).map((word) => word.text).join(" "));
    end = end.previous;
  }
  return lines.reverse();
}
