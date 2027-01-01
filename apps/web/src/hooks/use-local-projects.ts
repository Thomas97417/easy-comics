import { useEffect, useState } from "react";
import { listLocalDrafts, localDraftKey, watchDraftWrites, type DraftSummary } from "@/lib/comic/storage";

export function useLocalProjects(includeFolders = false) {
  const [drafts, setDrafts] = useState<DraftSummary[] | null>();
  useEffect(() => {
    let active = true;
    let ready = false;
    const entries = new Map<string, DraftSummary | undefined>();
    const publish = () => setDrafts([...entries.values()].filter((item) => item !== undefined));

    // Conserver les écritures intervenues pendant la lecture initiale, y compris les
    // passages sur le compte. Une sauvegarde ne doit pas relire toutes les planches.
    const unsubscribe = watchDraftWrites(({ key, local }) => {
      if (local?.folder && !includeFolders) return;
      if (!ready) {
        entries.set(key, local);
      } else if (local) {
        entries.set(key, local);
        publish();
      } else if (entries.delete(key)) {
        publish();
      }
    });
    const lists = [listLocalDrafts()];
    if (includeFolders) lists.push(listLocalDrafts(undefined, "archive"), listLocalDrafts(undefined, "trash"));
    void Promise.all(lists).then((pages) => {
      if (!active) return;
      for (const draft of pages.flat()) {
        const key = localDraftKey(draft);
        if (!entries.has(key)) entries.set(key, draft);
      }
      ready = true;
      publish();
    }, () => { if (active) setDrafts(null); });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [includeFolders]);
  return drafts;
}
