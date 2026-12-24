import { seriesTags, type SeriesTag } from "../../series-tags";

// Identifiant persistant indépendant de l'ordre des tags dans le catalogue.
function stableKey(text: string) {
  let key = 0;
  for (const char of text) key = (Math.imul(key, 31) + char.charCodeAt(0)) >>> 0;
  return key;
}

const labels = new Map(seriesTags.map(tag => [stableKey(tag), tag]));
if (labels.size !== seriesTags.length) throw new Error("Deux tags partagent un identifiant de compteur.");

// Deux entiers de 32 bits par tag présent. Les libellés restent dans la réponse publique.
export type Counts = Map<SeriesTag, number>;

export function encodeTotals(counts: Counts) {
  const data = new DataView(new ArrayBuffer(counts.size * 8));
  let offset = 0;
  for (const [tag, count] of counts) {
    if (!Number.isInteger(count) || count < 1 || count > 0xffffffff) throw new Error("Total de tag invalide");
    data.setUint32(offset, stableKey(tag));
    data.setUint32(offset + 4, count);
    offset += 8;
  }
  return data.buffer;
}

export function decodeTotals(totals: ArrayBuffer) {
  const counts: Counts = new Map();
  const data = new DataView(totals);
  for (let offset = 0; offset < data.byteLength; offset += 8) {
    const tag = labels.get(data.getUint32(offset));
    if (!tag) throw new Error("Tag du compteur introuvable");
    counts.set(tag, data.getUint32(offset + 4));
  }
  return counts;
}
