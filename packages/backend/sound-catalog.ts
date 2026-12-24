import { sound, soundPresets, type SoundPreset } from "./graphic-presets";

function category<Id extends string>(name: string, entries: [Id, string, SoundPreset][]) {
  return { name, examples: entries.map(([id, label, preset]) => ({ id, label, preset })) };
}

const bd = category("BD", [
  ["bd-explosion", "Explosion", soundPresets.boum],
  ["bd-coup", "Coup", sound("PAF !", "luckiest-guy", "#ff6740", "#291527", "#ffcf42", 12, -16, 8, 8)],
  ["bd-cassure", "Cassure", soundPresets.crac],
  ["bd-bulle", "Bulle", soundPresets.plop],
  ["bd-moteur", "Moteur", soundPresets.vroum],
  ["bd-silence", "Silence", soundPresets.chut],
]);

const comics = category("Comics", [
  ["comics-poing", "Coup de poing", sound("POW!", "bangers", "#ffed48", "#211339", "#ed214d", 24, 15, 14, 17)],
  ["comics-decharge", "Décharge", soundPresets.zap],
  ["comics-fracas", "Fracas", sound("SMASH!", "luckiest-guy", "#baff54", "#172741", "#299583", -12, 31, 8, 14)],
  ["comics-tir", "Coup de feu", sound("BLAM!", "anton", "#fff4d4", "#2c152c", "#e92e36", 0, -40, 25, 16)],
  ["comics-vitesse", "Vitesse", sound("WHOOSH", "faster-one", "#fafcff", "#142f69", "#43bfff", 8, 38, 6, 9)],
  ["comics-explosion", "Explosion", sound("KABOOM!", "bangers", "#ff743b", "#251125", "#ffd73a", 36, 0, -5, 19)],
]);

const manga = category("Manga", [
  ["manga-impact", "Impact", sound("ドン", "zen-kaku-gothic-new", "#151515", "#ffffff", "#151515", -7, 30, 22, 12)],
  ["manga-menace", "Menace", sound("ゴゴゴ", "zen-kaku-gothic-new", "#ffffff", "#111111", "#111111", 6, 26, -16, 15)],
  ["manga-cassure", "Cassure", sound("バキッ", "zen-kaku-gothic-new", "#111111", "#dedede", "#ffffff", 24, -34, 28, 0)],
  ["manga-battements", "Battements", sound("ドキドキ", "zen-kaku-gothic-new", "#252525", "#ffffff", "#999999", 18, 8, 8, 5)],
  ["manga-eclat", "Éclat", sound("キラッ", "zen-kaku-gothic-new", "#ffffff", "#252525", "#bbbbbb", -22, -32, 12, 6)],
  ["manga-silence", "Silence", sound("シーン", "zen-kaku-gothic-new", "#555555", "#ffffff", "#cccccc", 0, -16, 0, 0)],
]);

const webtoon = category("Webtoon", [
  ["webtoon-battements", "Battements", sound("Ba-dum", "fredoka", "#ff5a91", "#651d50", "#ffb5ce", 14, 9, 0, 6)],
  ["webtoon-message", "Message", sound("Ding !", "m-plus-rounded-1c", "#ffffff", "#4052aa", "#95e7ff", 9, -18, 10, 7)],
  ["webtoon-pas", "Pas", sound("Tap tap", "patrick-hand", "#384674", "#ffffff", "#a9b5ff", -6, 24, 0, 3)],
  ["webtoon-soupir", "Soupir", sound("Pfiou…", "caveat", "#4b8097", "#ffffff", "#b6ebeb", 18, -38, 6, 3)],
  ["webtoon-sursaut", "Sursaut", sound("HIC !", "lilita-one", "#fff5ce", "#863858", "#ff875d", -12, 35, -8, 8)],
  ["webtoon-porte", "Porte qui claque", sound("CLAC", "oswald", "#836bff", "#241a55", "#c5bfff", 0, 22, 14, 10)],
]);

const jeunesse = category("Jeunesse", [
  ["jeunesse-rebond", "Rebond", sound("BOÏNG !", "chewy", "#96ef59", "#255438", "#ffd444", 35, -10, -5, 10)],
  ["jeunesse-eclaboussure", "Éclaboussure", sound("SPLASH", "bubblegum-sans", "#71e5ff", "#185297", "#4da0f9", -16, 23, 12, 9)],
  ["jeunesse-rire", "Rire", sound("Hi hi !", "fredoka", "#ff76af", "#762557", "#ffcb59", 22, 12, -8, 5)],
  ["jeunesse-sommeil", "Sommeil", sound("Zzz…", "sniglet", "#837aee", "#36275e", "#c7dfff", -19, 42, 10, 4)],
  ["jeunesse-chat", "Chat", sound("Miaou", "chewy", "#ffa74d", "#672d35", "#ffce89", 18, -22, 4, 6)],
  ["jeunesse-chute", "Chute", sound("Patatras !", "lilita-one", "#ff645c", "#54223b", "#fadc4e", -24, 12, 6, 10)],
]);

const fantasy = category("Fantasy", [
  ["fantasy-enchantement", "Enchantement", sound("Tiling !", "almendra", "#ffef9f", "#71461b", "#ffbc3d", 24, 16, 5, 5)],
  ["fantasy-lames", "Lames", sound("CLANG", "cinzel", "#e0f2ff", "#222538", "#718da6", 6, -18, 14, 11)],
  ["fantasy-feu", "Feu", sound("FWOOSH", "metal-mania", "#ffcf50", "#70182a", "#ff5e19", -12, 45, 20, 12)],
  ["fantasy-disparition", "Disparition", sound("Pouf !", "uncial-antiqua", "#edd5ff", "#483273", "#c167ef", 25, -25, -8, 7)],
  ["fantasy-rugissement", "Rugissement", sound("GRAAAR", "pirata-one", "#e55738", "#321411", "#eeb162", 20, 28, 3, 14)],
  ["fantasy-tonnerre", "Tonnerre", sound("KRAK", "medievalsharp", "#fffdea", "#302152", "#a268ff", -5, -31, 20, 11)],
]);

const horror = category("Horreur", [
  ["horreur-grincement", "Grincement", sound("Criiic…", "creepster", "#c2ee9c", "#223429", "#557257", -15, 37, -8, 6)],
  ["horreur-cri", "Cri", sound("AAAH !", "nosifer", "#e6223e", "#240e16", "#720920", 22, 24, 6, 12)],
  ["horreur-goutte", "Goutte", sound("Plic", "rubik-wet-paint", "#a91133", "#310a16", "#ed7a7c", 2, -16, 0, 6)],
  ["horreur-coups", "Petits coups", sound("Toc toc", "special-elite", "#332833", "#fff6ee", "#b4a09a", 0, 15, 0, 3)],
  ["horreur-grognement", "Grognement", sound("GRRR", "metal-mania", "#bfb0c6", "#28132f", "#5a3d6c", -20, -32, 14, 10)],
  ["horreur-murmure", "Murmure", sound("Psst…", "shadows-into-light", "#2d3843", "#ffffff", "#a9bdbc", 10, -45, 8, 2)],
]);

const sciFi = category("Science-fiction", [
  ["sf-laser", "Laser", sound("PEW!", "audiowide", "#acfff6", "#13365b", "#04bde9", 0, 42, 29, 11)],
  ["sf-signal", "Signal", sound("BIP BIP", "vt323", "#8eff76", "#092d26", "#128177", 0, 0, 0, 6)],
  ["sf-parasites", "Parasites", sound("BZZZT", "chakra-petch", "#fff177", "#311942", "#f758b4", -7, -21, 12, 8)],
  ["sf-propulsion", "Propulsion", sound("VOOOM", "orbitron", "#e9eeff", "#242360", "#665dff", 8, 40, 23, 15)],
  ["sf-declic", "Déclic", sound("KLIK", "space-mono", "#f5fcff", "#263745", "#98abb5", 0, -10, 0, 8)],
  ["sf-alarme", "Alarme", sound("WEE-OO", "audiowide", "#ff5167", "#511539", "#ffba5e", 20, 0, -8, 9)],
]);

export const soundGroups = [
  { label: "Formats", categories: [bd, comics, manga, webtoon] },
  { label: "Univers", categories: [jeunesse, fantasy, horror, sciFi] },
];

export function defaultSoundCategory(vertical = false) {
  return vertical ? webtoon : bd;
}

export type SoundCategory = (typeof soundGroups)[number]["categories"][number];
export const soundCategories = soundGroups.flatMap<SoundCategory>(group => group.categories);
export const soundExamples = soundCategories.flatMap(({ name, examples }) =>
  examples.map(example => ({ ...example, category: name })));

type StyleId = (typeof soundExamples)[number]["id"];
const byId = Object.fromEntries(soundExamples.map(({ id, preset }) => [id, preset])) as Record<StyleId, SoundPreset>;

// Older proposals still refer to the six original presets by their sound.
export const soundStyles = { ...byId, ...soundPresets };
