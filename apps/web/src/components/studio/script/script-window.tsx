import { BookOpen } from "lucide-react";
import type { ComponentProps } from "react";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function ScriptWindow(props: ComponentProps<typeof DialogContent>) {
  return <DialogContent initialFocus={false} {...props}
    className="flex h-[min(94dvh,1060px)] flex-col gap-0 overflow-hidden rounded-xl p-0 duration-0 max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none sm:max-w-[min(96vw,1540px)]" />;
}

export function ScriptHeading({ title }: { title: string }) {
  return (
    <div className="min-w-0 max-md:pr-9">
      <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
        <BookOpen className="size-4 shrink-0 text-primary" /> <span className="truncate">Scénario et dialogues</span>
      </DialogTitle>
      <DialogDescription className="mt-1 truncate text-xs">{title}</DialogDescription>
    </div>
  );
}
