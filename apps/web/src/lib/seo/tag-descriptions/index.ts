import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { genres } from "./genres";
import { mangaAudiences } from "./manga-audiences";
import { fantasyMagic } from "./fantasy-magic";
import { scienceFuture } from "./science-future";
import { combatProgression } from "./combat-progression";
import { characters } from "./characters";
import { relationships } from "./relationships";
import { timesPlaces } from "./times-places";
import { creatures } from "./creatures";
import { society } from "./society";
import { crimeSuspense } from "./crime-suspense";
import { artsSports } from "./arts-sports";
import { moods } from "./moods";

export const tagDescriptions = {
  ...genres,
  ...mangaAudiences,
  ...fantasyMagic,
  ...scienceFuture,
  ...combatProgression,
  ...characters,
  ...relationships,
  ...timesPlaces,
  ...creatures,
  ...society,
  ...crimeSuspense,
  ...artsSports,
  ...moods,
} satisfies Record<SeriesTag, string>;
