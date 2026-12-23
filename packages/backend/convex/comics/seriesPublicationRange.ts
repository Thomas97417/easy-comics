import { compareValues } from "convex/values";
import { mergedStream, QueryStream, SingletonStream, type IndexBounds, type IndexKey } from "convex-helpers/server/stream";
import type { Doc } from "../_generated/dataModel";

type Row = Doc<"seriesCatalog">;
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

// Dans l'index des chapitres, toutes les séries de même longueur sont déjà
// classées par date. Sauter les longues séquences et les lire à la demande.
function chapterCandidates(chapters: QueryStream<Row>, lastCount: number) {
  const descending = chapters.getOrder() === "desc";
  const rows: Row[] = [];
  const groups: QueryStream<Row>[] = [];
  let iterator: AsyncIterator<Row> | undefined = chapters[Symbol.asyncIterator]();

  async function advance() {
    if (!iterator) return false;
    const next = await iterator.next();
    if (next.done) return false;
    const row = next.value;
    rows.push(row);
    if (rows[rows.length - initialReads]?.chapterCount === row.chapterCount) {
      rows.splice(-initialReads);
      const prefix = [...chapters.getEqualityIndexFilter(), row.chapterCount];
      groups.push(chapters.narrow({
        lowerBound: prefix, lowerBoundInclusive: true, upperBound: prefix, upperBoundInclusive: true,
      }));
      // Si le groupe touche la borne incluse, il n'y a plus de plage à ouvrir.
      iterator = row.chapterCount === lastCount ? undefined : chapters.narrow({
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
        sources.push(new SingletonStream(row, chapters.getOrder(), [...dateFields], key, []));
      }
    }
    return sources.length ? mergedStream(sources, [...dateFields]) : null;
  }

  return { advance, ordered };
}

// Les deux parcours partagent un curseur de date, quel que soit le préfixe
// fixe de l'index (statut, tag ou format) et le parcours choisi à la page précédente.
export function publicationsInRange(dates: QueryStream<Row>, chapters: QueryStream<Row>, min: number, max: number) {
  return new PublicationRange(mergedStream([dates], [...dateFields]), chapters, min, max);
}

class PublicationRange extends QueryStream<Row> {
  constructor(
    private readonly dates: QueryStream<Row>,
    private readonly chapters: QueryStream<Row>,
    private readonly min: number,
    private readonly max: number,
    private readonly bounds: IndexBounds = {
      lowerBound: [], lowerBoundInclusive: true, upperBound: [], upperBoundInclusive: true,
    },
  ) { super(); }

  getOrder() { return this.dates.getOrder(); }
  getIndexFields() { return this.dates.getIndexFields(); }
  getEqualityIndexFilter() { return []; }
  narrow(bounds: IndexBounds) {
    return new PublicationRange(this.dates.narrow(bounds), this.chapters, this.min, this.max, bounds);
  }

  async *iterWithKeys(): AsyncGenerator<[Row | null, IndexKey]> {
    const ascending = this.getOrder() === "asc";
    const candidates = chapterCandidates(this.chapters, ascending ? this.max : this.min);
    // Une petite plage se résout en une recherche. Sur les pages suivantes,
    // commencer directement après la dernière date affichée.
    if (!this.bounds.lowerBound.length && !this.bounds.upperBound.length) {
      for (let i = 0; i < initialReads; i++) {
        if (!await candidates.advance()) {
          yield* candidates.ordered(this.bounds)?.iterWithKeys() ?? [];
          return;
        }
      }
    }

    // Une page dense s'arrête dès qu'elle est remplie. Pour chaque date hors
    // plage, avancer aussi dans l'index des chapitres. Dès qu'il est complet,
    // fusionner les candidats restants après la date atteinte, sans doublons.
    let remaining = this.bounds;
    for await (const [row, key] of this.dates.iterWithKeys()) {
      if (row && row.chapterCount >= this.min && row.chapterCount <= this.max) {
        remaining = ascending
          ? { ...this.bounds, lowerBound: key, lowerBoundInclusive: false }
          : { ...this.bounds, upperBound: key, upperBoundInclusive: false };
        yield [row, key];
      } else if (await candidates.advance()) {
        yield [null, key];
      } else {
        yield* candidates.ordered(remaining)?.iterWithKeys() ?? [];
        return;
      }
    }
  }
}
