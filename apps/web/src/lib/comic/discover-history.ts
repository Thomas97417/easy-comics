import type { ParsedLocation, RouterEvents } from "@tanstack/react-router";
import type { CollectionLayout } from "@/components/comics/layout-toggle";
import type { RouteListCache } from "@/hooks/use-route-list";
import type { FormatFilter, SeriesSort } from "./series-sort";
import type { SeriesCriteriaSearch } from "./series-criteria";

export type DiscoverSearch = SeriesCriteriaSearch & {
  format?: FormatFilter;
  vue?: "series" | "createurs";
  periode?: "global";
  tri?: SeriesSort;
  tags?: string;
};

type Position = { top: number; anchor?: { href: string; offset: number } };

export type DiscoverVisit = {
  search: DiscoverSearch;
  index: number;
  layout?: CollectionLayout;
  visible?: number;
  fullCatalog?: boolean;
  position?: Position;
  lists: RouteListCache;
  readers: Set<string>;
};

const cardSelector = "[data-discover-results] > *";

function cardHref(card: Element) {
  const link = card.matches("a") ? card : card.querySelector("a");
  return link?.getAttribute("href");
}

function position(): Position {
  const top = window.scrollY;
  // Si la largeur change pendant la lecture, retrouver la carte ouverte
  // même lorsqu’elle n’occupe plus la même rangée.
  const focused = document.activeElement?.closest(cardSelector);
  if (focused) {
    const bounds = focused.getBoundingClientRect();
    const href = cardHref(focused);
    if (href && bounds.bottom > 0 && bounds.top < window.innerHeight) {
      return { top, anchor: { href, offset: bounds.top } };
    }
  }
  for (const card of document.querySelectorAll(cardSelector)) {
    const { top: offset, bottom } = card.getBoundingClientRect();
    if (bottom <= 0) continue;
    if (offset > 0 && !card.previousElementSibling) break;
    const href = cardHref(card);
    if (href) return { top, anchor: { href, offset } };
  }
  return { top };
}

export function restoreDiscoverPosition({ top, anchor }: Position) {
  if (anchor) {
    for (const card of document.querySelectorAll(cardSelector)) {
      if (cardHref(card) !== anchor.href) continue;
      top = window.scrollY + card.getBoundingClientRect().top - anchor.offset;
      break;
    }
  }
  window.scrollTo({ top, behavior: "instant" });
}

// Une visite appartient à une entrée d’historique, même si deux URL sont identiques.
export function createDiscoverHistory() {
  const visits = new Map<string, DiscoverVisit>();
  function origin(location: ParsedLocation) {
    const id = location.state.__TSR_key;
    if (id) return Array.from(visits.values()).find((visit) => visit.readers.has(id));
  }
  return {
    origin,
    find(location: ParsedLocation) {
      return visits.get(location.state.__TSR_key ?? "");
    },
    remember(location: ParsedLocation, visit: DiscoverVisit) {
      const id = location.state.__TSR_key;
      if (!id) return;
      visits.delete(id);
      visits.set(id, visit);
      // Borner les pages conservées en mémoire dans cet onglet.
      if (visits.size > 8) visits.delete(visits.keys().next().value!);
    },
    navigate({ fromLocation: from, toLocation: to }: RouterEvents["onBeforeNavigate"]) {
      const id = to.state.__TSR_key;
      if (!from || !id || from.state.__TSR_key === id) return;
      const catalog = visits.get(from.state.__TSR_key ?? "");
      if (catalog) catalog.position = position();
      if (!/^\/(publications|series|createurs)\//.test(to.pathname)) return;
      const visit = catalog ?? origin(from);
      if (visit && to.state.__TSR_index >= from.state.__TSR_index && to.state.__TSR_index > visit.index) {
        visit.readers.add(id);
      }
    },
  };
}
