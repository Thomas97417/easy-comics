import { decodeComicFile } from "/src/lib/comic/project-file.ts";
import { draftStorageKey, readDraft, writeDraft } from "/src/lib/comic/storage.ts";

const button = document.querySelector("#atelier");
button.hidden = false;
button.addEventListener("click", async () => {
  const page = document.querySelector('[aria-current="location"]').hash.slice(-1);
  button.disabled = true;
  button.textContent = "Ouverture…";
  try {
    const keys = {};
    for (const n of [1, 2, 3]) {
      const file = await fetch("./atelier/0" + n + ".comic");
      if (!file.ok) throw new Error("Chapitre indisponible");
      const comic = await decodeComicFile(await file.blob());
      // L’identifiant de la première séquence, unique et stable, permet de reprendre les retouches.
      const draftKey = comic.pages[0].id;
      const key = draftStorageKey(draftKey);
      if (!await readDraft(key)) await writeDraft(key, { draftKey, comic });
      keys[n] = draftKey;
    }
    location.assign("/atelier?webtoon=true&brouillon=" + keys[page]);
  } catch (error) {
    console.error(error);
    button.disabled = false;
    button.textContent = "Réessayer";
    document.querySelector("[role=status]").textContent =
      "Impossible d’ouvrir les brouillons. Vérifiez le stockage local du navigateur.";
  }
});
