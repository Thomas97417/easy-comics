import { useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { hasCurrentDraft, listLocalDrafts } from "@/lib/comic/storage";
import { projectKey, readStudioSession, serializeStudioSession, studioSessionKey } from "@/lib/comic/studio-session";
import { writeLocalValue } from "@/lib/local-storage";
import { findTab, type ProjectTab, type StudioSearch } from "./project-tab";

async function localEntry(explicit: boolean): Promise<StudioSearch> {
  if (await hasCurrentDraft()) return explicit ? { local: true } : {};
  if (explicit) {
    const [latest] = await listLocalDrafts();
    if (latest?.draftId) return { brouillon: latest.draftId, webtoon: latest.webtoon };
  }
  return { nouveau: true };
}

function useStudioEntry(search: StudioSearch, initial: ReturnType<typeof readStudioSession>) {
  const navigate = useNavigate();
  const [resume, setResume] = useState<StudioSearch | undefined>(() => {
    if (Object.values(search).some(value => value !== undefined)) return;
    if (initial.empty) return { nouveau: true };
    const previous = initial.active?.search;
    if (previous?.projet || previous?.brouillon) return { ...previous, conversation: undefined };
  });
  if (resume && (search.nouveau || search.projet || search.brouillon || search.local)) setResume(undefined);

  const direct = search.nouveau || search.projet || search.brouillon || search.conversation;
  const checkLocal = !direct && !resume;
  const [local, setLocal] = useState<StudioSearch>();
  useEffect(() => {
    if (!checkLocal) return setLocal(undefined);
    let active = true;
    void localEntry(!!search.local).then(
      entry => { if (active) setLocal(entry); },
      () => { if (active) setLocal({ nouveau: true }); },
    );
    return () => { active = false; };
  }, [checkLocal, search.local]);

  const target = direct ? search : resume ?? local;
  useLayoutEffect(() => {
    if (target !== search && (target?.projet || target?.brouillon || target?.nouveau)) {
      void navigate({ to: "/atelier", search: target, replace: true, resetScroll: false });
    }
  }, [navigate, search, target]);
  return target;
}

export function useProjectSession(search: StudioSearch, ownerId?: string) {
  const key = studioSessionKey(ownerId);
  const [initial] = useState(() => readStudioSession(key));
  const [tabs, setTabs] = useState<ProjectTab[]>(initial.tabs);
  const [lastId, remember] = useState(initial.active?.id);
  const target = useStudioEntry(search, initial);
  // L’ordre des panneaux reste stable quand on déplace ou renomme des projets homonymes.
  const panels = useMemo(() => [...tabs].sort((a, b) => a.openingIndex - b.openingIndex), [tabs]);
  let active: ProjectTab | undefined;
  if (target && !target.nouveau) {
    active = findTab(tabs, target);
    if (!active) {
      active = { id: projectKey(target), search: target, openingIndex: (panels.at(-1)?.openingIndex ?? -1) + 1 };
      setTabs([...tabs, active]);
    }
    if (active.id !== lastId) remember(active.id);
  }

  // La création n’est pas un onglet. Garder le dernier projet réel pour la reprise.
  const last = tabs.find(tab => tab.id === lastId) ?? tabs[0];
  const saved = useMemo(() => serializeStudioSession(tabs, last?.id), [tabs, last?.id]);
  useLayoutEffect(() => {
    if (tabs.length || initial.tabs.length || lastId) writeLocalValue(key, saved);
  }, [key, saved, tabs.length, initial.tabs.length, lastId]);

  return { tabs, setTabs, panels, active, last, target };
}
