import { compareValues } from "convex/values";
import { mergedStream, QueryStream, SingletonStream, type IndexBounds, type IndexKey } from "convex-helpers/server/stream";
import type { Doc } from "../_generated/dataModel";

type Row = Doc<"seriesCatalog">;
export type LengthRange = { field: "chapterCount" | "publicPageCount"; min: number; max: number };
export type IndexedRange = LengthRange & { rows: QueryStream<Row> };
const dateFields = ["lastPublishedAt", "seriesCreatedAt", "_creationTime", "_id"] as const;
const initialReads = 5;

function withinBounds(key: IndexKey, bounds: IndexBounds) {
  function compare(bound: IndexKey) {
    for (let i = 0; i < bound.length; i++) {
      const diff = compareValues(key[i], bound[i]);
      if (diff) return diff;
    }
    return 0;
  }
  return compare(bounds.lowerBound) >= (bounds.lowerBoundInclusive ? 0 : 1)
    && compare(bounds.upperBound) <= (bounds.upperBoundInclusive ? 0 : -1);
}

// Dans les index de chapitres et de pages, toutes les séries de même longueur sont déjà
// classées par date. Sauter les longues séquences et les lire à la demande.
function lengthCandidates({ rows: index, field, min, max }: IndexedRange) {
  const descending = index.getOrder() === "desc";
  const lastCount = descending ? min : max;
  const rows: Row[] = [];
  const groups: QueryStream<Row>[] = [];
  let iterator: AsyncIterator<Row> | undefined = index[Symbol.asyncIterator]();

  async function advance() {
    if (!iterator) return false;
    const next = await iterator.next();
    if (next.done) return false;
    const row = next.value;
    const count = row[field]!;
    rows.push(row);
    if (rows[rows.length - initialReads]?.[field] === count) {
      rows.splice(-initialReads);
      const prefix = [...index.getEqualityIndexFilter(), count];
      groups.push(index.narrow({
        lowerBound: prefix, lowerBoundInclusive: true, upperBound: prefix, upperBoundInclusive: true,
      }));
      // Si le groupe touche la borne incluse, il n'y a plus de plage à ouvrir.
      iterator = count === lastCount ? undefined : index.narrow({
        lowerBound: descending ? [] : prefix, lowerBoundInclusive: descending,
        upperBound: descending ? prefix : [], upperBoundInclusive: !descending,
      })[Symbol.asyncIterator]();
    }
    return true;
  }

  function ordered(bounds: IndexBounds) {
    const sources: QueryStream<Row>[] = [];
    if (groups.length) sources.push(mergedStream(groups, [...dateFields]).narrow(bounds));
    for (const row of rows) {
      const key = dateFields.map(field => row[field]);
      if (withinBounds(key, bounds)) {
        sources.push(new SingletonStream(row, index.getOrder(), [...dateFields], key, []));
      }
    }
    return sources.length ? mergedStream(sources, [...dateFields]) : null;
  }

  return { advance, ordered, groups };
}

// Les parcours partagent un curseur de date, quel que soit le préfixe
// fixe de l'index (statut, tag ou format) et le parcours choisi à la page précédente.
export function publicationsInRange(dates: QueryStream<Row>, ranges: IndexedRange[]) {
  return new PublicationRange(mergedStream([dates], [...dateFields]), ranges);
}

class PublicationRange extends QueryStream<Row> {
  constructor(
    private readonly dates: QueryStream<Row>,
    private readonly ranges: IndexedRange[],
    private readonly bounds: IndexBounds = {
      lowerBound: [], lowerBoundInclusive: true, upperBound: [], upperBoundInclusive: true,
    },
  ) { super(); }

  getOrder() { return this.dates.getOrder(); }
  getIndexFields() { return this.dates.getIndexFields(); }
  getEqualityIndexFilter() { return []; }
  narrow(bounds: IndexBounds) {
    return new PublicationRange(this.dates.narrow(bounds), this.ranges, bounds);
  }

  async *iterWithKeys(): AsyncGenerator<[Row | null, IndexKey]> {
    const ascending = this.getOrder() === "asc";
    const candidates = this.ranges.map(lengthCandidates);
    let dates: QueryStream<Row> | null = this.dates;
    let remaining = this.bounds;

    // Un index épuisé donne une liste ordonnée de candidats. Si elle contient
    // un grand groupe à lire à la demande, l'autre critère peut encore la réduire.
    async function switchIfComplete() {
      for (const [i, source] of candidates.entries()) {
        if (await source.advance()) continue;
        dates = source.ordered(remaining);
        if (source.groups.length) candidates.splice(i, 1);
        else candidates.length = 0;
        return true;
      }
      return false;
    }

    if (!remaining.lowerBound.length && !remaining.upperBound.length) {
      for (let i = 0; i < initialReads; i++) {
        if (await switchIfComplete()) break;
      }
    }

    while (dates) {
      if (!candidates.length) {
        yield* dates.iterWithKeys();
        return;
      }
      const current: QueryStream<Row> = dates;
      for await (const [row, key] of current.iterWithKeys()) {
        const matches = row && this.ranges.every(({ field, min, max }) => {
          const count = row[field];
          return count !== undefined && count >= min && count <= max;
        });
        // Chaque date écartée fait avancer les index de longueur. La fusion
        // reprend après la dernière date parcourue, sans doublons.
        if (!matches && await switchIfComplete()) break;
        remaining = ascending
          ? { ...this.bounds, lowerBound: key, lowerBoundInclusive: false }
          : { ...this.bounds, upperBound: key, upperBoundInclusive: false };
        yield [matches ? row : null, key];
      }
      if (current === dates) return;
    }
  }
}
