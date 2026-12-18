import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { comicButton } from "../comic-layout";

export const creationButton = comicButton;
export const publishButton = cn(buttonVariants({ variant: "brand" }), comicButton);
export const readButton = cn(buttonVariants({ variant: "secondary" }), comicButton);
export const creationInput = "rounded-md border-input bg-background text-base md:text-sm dark:bg-background";

export const creationMenu = "rounded-lg p-1 [&_[role=menuitem]]:cursor-pointer [&_[role=menuitem]]:rounded-md [&_[role=menuitem]]:py-2.5 [&_[role=menuitem]]:text-[13px]";

export function CreationOptions({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Options de « ${title} »`}
        render={<Button type="button" variant="ghost" size="icon-lg" className="rounded-md text-muted-foreground pointer-coarse:size-11" />}
      >
        <Ellipsis aria-hidden="true" className="size-[18px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("w-56", creationMenu)}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
