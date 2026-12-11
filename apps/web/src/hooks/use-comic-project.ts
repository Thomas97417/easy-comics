import { useEffect, useReducer, useState } from "react";
import type { Comic } from "@/lib/comic/model";
import { sampleComic } from "@/lib/comic/sample";
import { readDraft, writeDraft } from "@/lib/comic/storage";

type History = { comic: Comic; past: Comic[]; future: Comic[] };
type Action =
  | { type: "change"; update: (comic: Comic) => Comic }
  | { type: "restore"; comic: Comic }
  | { type: "undo" }
  | { type: "redo" };

function updateHistory(history: History, action: Action): History {
  const { comic, past, future } = history;
  switch (action.type) {
    case "change": {
      const next = action.update(comic);
      if (next === comic) return history;
      return { comic: next, past: [...past.slice(-49), comic], future: [] };
    }
    case "undo": {
      const previous = past.at(-1);
      if (!previous) return history;
      return { comic: previous, past: past.slice(0, -1), future: [comic, ...future] };
    }
    case "redo": {
      const [next, ...remaining] = future;
      if (!next) return history;
      return { comic: next, past: [...past, comic], future: remaining };
    }
    case "restore":
      return past.length || future.length ? history : { comic: action.comic, past: [], future: [] };
  }
}

export function useComicProject() {
  const [history, dispatch] = useReducer(updateHistory, {
    comic: sampleComic,
    past: [],
    future: [],
  });
  const [storage, setStorage] = useState<"opening" | "ready" | "failed">("opening");
  const [saved, setSaved] = useState<Comic>();
  const [failed, setFailed] = useState<Comic>();
  const { comic } = history;

  useEffect(() => {
    let active = true;
    readDraft()
      .then((draft) => {
        if (!active) return;
        if (draft?.pages.length) {
          dispatch({ type: "restore", comic: draft });
          setSaved(draft);
        }
        setStorage("ready");
      })
      .catch(() => {
        if (active) setStorage("failed");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (storage !== "ready") return;
    let current = true;
    writeDraft(comic)
      .then(() => {
        if (current) {
          setSaved(comic);
          setFailed(undefined);
        }
      })
      .catch(() => {
        if (current) setFailed(comic);
      });
    return () => {
      current = false;
    };
  }, [comic, storage]);

  const saveStatus =
    storage === "failed" || failed === comic ? "failed" : saved === comic ? "saved" : "saving";
  return {
    comic,
    saveStatus,
    change: (update: (comic: Comic) => Comic) => dispatch({ type: "change", update }),
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  } as const;
}
