import { useRef, useState } from "react";
import { ArrowUp, ImagePlus, Layers3, LoaderCircle, WandSparkles, X, LayoutGrid } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { IconButton } from "../studio-controls";
import { Thumbnail } from "./thumbnail";
import type { AgentProps } from "./types";

const suggestions = [
  {
    icon: LayoutGrid,
    label: "Créer une planche",
    prompt: "Crée une planche de 3 cases avec des dialogues. L’histoire se déroule ",
  },
  { icon: ImagePlus, label: "Générer une image", prompt: "Génère une illustration de " },
  { icon: WandSparkles, label: "Modifier la sélection", prompt: "Sur la sélection, " },
];

type Props = Pick<AgentProps, "editor"> & {
  disabled: boolean;
  active?: boolean;
  revising?: boolean;
  reuseAttachments?: boolean;
  busy?: boolean;
  submit?: (text: string, files: File[]) => Promise<boolean>;
};

export function Composer({ editor, disabled, active, revising, reuseAttachments, busy, submit }: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const { selectedEntries, selectedLayers, page } = editor;
  const selection = selectedEntries.map((e) => e.name).join(", ");
  const selectedImages = selectedLayers.filter((l) => l.kind === "image").length;
  const blocked = disabled || busy || (active && !revising);
  return (
    <form
      className="shrink-0 border-t p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!submit || blocked || !text.trim()) return;
        try {
          if (!(await submit(text.trim(), files))) return;
          setText("");
          setFiles([]);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Erreur lors de l’envoi.");
        }
      }}
    >
      {!active && (
        <div className="mb-2 flex flex-wrap gap-1">
          {suggestions.map(({ label, icon: Icon, prompt }) => (
            <Button
              key={label}
              type="button"
              className="cursor-pointer rounded-lg text-[11px]"
              variant="outline"
              size="xs"
              disabled={disabled || !!busy || (label === "Modifier la sélection" && !selection)}
              onClick={() => {
                setText((current) => (current ? current + "\n" + prompt : prompt));
                field.current?.focus();
              }}
            >
              <Icon className="text-primary" />
              {label}
            </Button>
          ))}
        </div>
      )}
      <div
        className="mb-2 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground"
        title={selection}
      >
        <Layers3 className="size-3.5 shrink-0" />
        <span className="truncate">
          {page.name}
          {selection && " · " + selection}
        </span>
        {selectedEntries.length > 0 && (
          <IconButton
            label="Désélectionner"
            className="ml-auto size-5"
            onClick={() => editor.selectLayer(null)}
          >
            <X />
          </IconButton>
        )}
      </div>
      <div className="rounded-xl border bg-background p-2 shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/15">
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 p-1">
            {files.map((file, i) => (
              <span key={i} className="relative">
                <Thumbnail source={file} alt={file.name} />
                <IconButton
                  label={"Retirer " + file.name}
                  className="absolute -right-1 -top-1 size-5 rounded-full border bg-background"
                  onClick={() => setFiles(files.filter((_, index) => index !== i))}
                >
                  <X />
                </IconButton>
              </span>
            ))}
          </div>
        )}
        <Textarea
          aria-label="Message à l’agent"
          ref={field}
          rows={2}
          placeholder={
            revising
              ? "Demandez un autre découpage…"
              : active
                ? "Terminez la proposition en cours…"
                : "Décrivez une scène ou une modification…"
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={6000}
          disabled={disabled || busy}
          className="max-h-36 min-h-12 resize-none border-0 p-1 text-[13px] leading-5 focus-visible:ring-0"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="flex items-center justify-between">
          <input
            type="file"
            multiple
            ref={input}
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const next = files.concat(Array.from(e.target.files ?? []));
              e.target.value = "";
              if (next.length > 4) return void toast.error("Quatre pièces jointes maximum.");
              setFiles(next);
            }}
          />
          <IconButton
            label="Joindre des images"
            disabled={disabled || busy || files.length >= 4}
            onClick={() => input.current?.click()}
          >
            <ImagePlus />
          </IconButton>
          <Button
            type="submit"
            className="cursor-pointer rounded-lg"
            aria-label="Envoyer"
            size="icon"
            disabled={blocked || !text.trim()}
          >
            {busy ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}
          </Button>
        </div>
      </div>
      {!disabled && (
        <p className="mt-1.5 text-[10px] leading-4 text-muted-foreground">
          Chat facturé sur OpenRouter. Contexte, fiches, pièces jointes
          {selectedImages ? " et " + Math.min(4, selectedImages) + " image(s) sélectionnée(s)" : ""} transmis
          à l’envoi.
          {reuseAttachments &&
            files.length === 0 &&
            " Les pièces jointes du découpage précédent seront réutilisées."}
        </p>
      )}
    </form>
  );
}
