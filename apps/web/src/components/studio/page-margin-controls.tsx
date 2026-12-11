import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ComicPage } from "@/lib/comic/model";
import { maximumPageMargin, pageMargin } from "@/lib/comic/page-margins";
import { NumberField } from "./inspector-fields";

type Props = { page: ComicPage; onChange: (margin: number) => void };

export function PageMarginField({ page, onChange }: Props) {
  const margin = pageMargin(page);
  return (
    <NumberField
      label="Marge de page"
      value={margin}
      suffix="px"
      min={0}
      max={maximumPageMargin(page)}
      onCommit={(value) => {
        if (value !== margin) onChange(value);
      }}
    />
  );
}

export function PageMarginButton(props: Props) {
  return (
    <Dialog>
      <DialogTrigger
        aria-label="Marge de page"
        title="Marge de page"
        render={<Button type="button" variant="outline" className="h-7 cursor-pointer rounded-[7px] px-2 sm:h-8" />}
      >
        Marge
      </DialogTrigger>
      <DialogContent className="rounded-xl p-5 sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>Marge de page</DialogTitle>
          <DialogDescription>Saisissez 0 pour désactiver le repère de marge.</DialogDescription>
        </DialogHeader>
        <PageMarginField {...props} />
      </DialogContent>
    </Dialog>
  );
}
