import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { comicWidth } from "@/components/comics/comic-layout";
import { BubblePreview } from "@/components/studio/bubbles/bubble-preview";
import { ComicSurface } from "@/components/studio/comic-surface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import { customizeSample, sampleDialogue } from "@/lib/comic/sample";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { cn } from "@/lib/utils";
import { StudioGuide } from "./studio-guide";

const presets = bubblePresets.filter(({ id }) => ["dialogue", "thought", "shout", "radio"].includes(id));
const maxLength = 36;

export function LandingFeatures() {
  const navigate = useNavigate();
  const [dialogue, setDialogue] = useState(sampleDialogue.text);
  const [preset, setPreset] = useState(presets[0]);
  const [opening, setOpening] = useState(false);
  const { comic, preview } = useMemo(() => customizeSample(dialogue, preset.appearance), [dialogue, preset]);

  async function openInStudio() {
    setOpening(true);
    try {
      const draftKey = crypto.randomUUID();
      await writeDraft(draftStorageKey(draftKey), { comic, draftKey });
      await navigate({ to: "/atelier", search: { brouillon: draftKey, exemple: true } });
    } catch {
      toast.error("Impossible d’ouvrir ce brouillon. Vérifiez le stockage de votre navigateur et réessayez.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <section id="fonctionnalites" aria-labelledby="features-title" className="border-b bg-muted/40">
      <div className={cn(comicWidth, "py-8 sm:py-11")}>
        <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
          <h2 id="features-title" className="comic-type section-title text-[clamp(1.6rem,6.8vw,2.4rem)]">
            Essayez l’atelier
          </h2>
          <StudioGuide />
        </div>
        <div className="grid items-center gap-6 md:grid-cols-[1.4fr_1fr] lg:gap-12 xl:gap-16">
          <ComicSurface
            page={preview} label={`Extrait de ${comic.title} · ${preset.name} « ${dialogue} »`}
            className="block h-auto w-full rounded-md shadow-[4px_5px_0_#000]"
          />
          <div className="grid gap-5 lg:gap-6">
            <div className="grid gap-2.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="sample-dialogue" className="text-sm font-semibold">Votre réplique</Label>
                <span aria-hidden="true" className="text-xs text-muted-foreground tabular-nums">{dialogue.length} / {maxLength}</span>
              </div>
              <Input
                id="sample-dialogue" type="text" autoComplete="off" maxLength={maxLength} placeholder="Écrivez votre réplique…"
                value={dialogue} onChange={(event) => setDialogue(event.target.value)} disabled={opening}
                className="h-12 rounded-md bg-background px-3.5 text-base md:text-base"
              />
            </div>
            <fieldset disabled={opening}>
              <legend className="mb-2.5 text-sm font-semibold">Style de bulle</legend>
              <div className="grid grid-cols-4 gap-2">
                {presets.map((option) => (
                  <Button
                    key={option.id} variant="outline" type="button" aria-pressed={preset.id === option.id}
                    onClick={() => setPreset(option)}
                    className="h-[4.5rem] min-w-0 flex-col gap-1 rounded-md px-0 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground dark:aria-pressed:border-primary"
                  >
                    <BubblePreview appearance={option.appearance} className="h-7 w-14" />
                    {option.name}
                  </Button>
                ))}
              </div>
            </fieldset>
            <Button
              type="button" variant="secondary" disabled={opening} onClick={openInStudio}
              className="h-12 gap-3 rounded-md px-5 text-sm font-semibold sm:w-fit"
            >
              Continuer dans l’atelier <ArrowUpRight className="size-[18px]" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
