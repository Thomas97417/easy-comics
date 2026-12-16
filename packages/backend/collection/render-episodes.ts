// Point d’entrée navigateur de la commande d’import. Le rendu utilise les
// mêmes polices, les mêmes calques et les mêmes JPEG que l’atelier.
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "../../../apps/web/src/lib/comic/fonts.css";
import { episodeImages, pageImage } from "../../../apps/web/src/lib/comic/export";
import { panels } from "../../../apps/web/src/lib/comic/webtoons/layout";
import { sampleEpisode } from "../../../apps/web/src/lib/comic/webtoons/stories";
import { webtoonSamples } from "./webtoons";

async function render() {
  const files = new FormData();
  for (const story of webtoonSamples) {
    document.body.textContent = "Rendu de « " + story.title + " »…";
    const { pages } = sampleEpisode(story);
    const portrait = panels(story)(2, story.title, [0, 0, 1080, 1512]);
    const cover = { ...pages[0], height: 1512, layers: [portrait] };
    const image = await pageImage(cover, "image/jpeg", { maxSide: 1200, quality: 0.92 });
    files.set(story.slug + "-apercu.jpg", image);
    let i = 0;
    for (const page of pages) {
      for await (const part of episodeImages(page)) files.set(story.slug + "-" + i++ + ".jpg", part);
    }
  }
  const response = await fetch(location.pathname, { method: "POST", body: files });
  if (!response.ok) throw new Error("Échec du rendu local.");
  document.body.textContent = "Rendu terminé. " + webtoonSamples.length + " chapitres prêts.";
}

render().catch((error) => { document.body.textContent = String(error); });
