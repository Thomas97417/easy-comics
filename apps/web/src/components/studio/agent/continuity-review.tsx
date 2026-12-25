import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { imageModels, providerNames } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ImageEstimate } from "./storyboard-approval";
import { useTurnModel } from "./turn-model";
import type { Turn } from "./types";

type Props = {
  turn: Turn;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => void;
};

export function ContinuityReview({ turn, busy, run }: Props) {
  const resolve = useMutation(api.agent.director.resolveIssues);
  const [images, setImages] = useState<number[]>([]);
  const model = turn.settings.imageModel;
  const { label, provider } = imageModels[model as keyof typeof imageModels];
  const { locked, insufficient } = useTurnModel(turn, model, images.length);
  const submit = (images: number[]) => run(() => resolve({ id: turn._id, images }));
  return (
    <div className="space-y-2 text-xs leading-5">
      <p className="font-medium">Raccords à vérifier sur les dessins</p>
      {turn.direction?.issues?.map(({ image, correction }) => (
        <label key={image} className="flex cursor-pointer items-start gap-2">
          <Checkbox aria-label={`Retoucher l’illustration ${image}`} className="mt-0.5 shrink-0 rounded"
            disabled={busy} checked={images.includes(image)}
            onCheckedChange={checked => setImages(selected => checked ? [...selected, image] : selected.filter(n => n !== image))} />
          <span><strong>Illustration {image}</strong> · {correction}</span>
        </label>
      ))}
      <p className="text-muted-foreground">
        Chaque dessin coché nécessite une nouvelle image. Vous pourrez comparer le résultat aux originaux.
      </p>
      {!!images.length && <>
        <p>{label} · {providerNames[provider]}</p>
        <ImageEstimate turn={turn} imageModel={model} count={images.length} />
        {insufficient && <p role="alert">Quota Trame insuffisant pour ces retouches.</p>}
        <Button type="button" variant="brand" size="sm" className="w-full rounded-md"
          disabled={busy || locked || insufficient} onClick={() => submit(images)}>
          Retoucher {images.length} image{images.length > 1 ? "s" : ""}
        </Button>
      </>}
      <Button type="button" variant="outline" size="sm" className="w-full rounded-md"
        disabled={busy} onClick={() => submit([])}>Continuer sans retouche</Button>
    </div>
  );
}
