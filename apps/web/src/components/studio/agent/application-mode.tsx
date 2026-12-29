import { ChevronDown, Eye, ScanEye, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { StudioMenu } from "../studio-controls";

type Props = {
  direct: boolean;
  director?: boolean;
  setDirector?: (enabled: boolean) => void;
  disabled: boolean;
  onChange: (direct: boolean) => void;
};

export function ApplicationMode({ direct, disabled, onChange, director, setDirector }: Props) {
  const Icon = director ? ScanEye : direct ? Zap : Eye;
  const label = director ? "Directeur" : direct ? "Auto" : "Aperçu";

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={<Button type="button" variant="ghost" size="sm" />}
        disabled={disabled}
        aria-label={`Mode d’application · ${label}`}
        className={cn(
          "ml-auto gap-1 rounded-full px-2 font-medium",
          direct || director
            ? "bg-accent text-accent-foreground hover:bg-accent/80 hover:text-accent-foreground dark:hover:bg-accent/80"
            : "text-muted-foreground",
        )}
      >
        <Icon aria-hidden="true" className="size-3.5 @min-[268px]:@max-[296px]:hidden" />
        <span className="@max-[268px]:sr-only">{label}</span>
        <ChevronDown aria-hidden="true" className="size-3 opacity-75" />
      </DropdownMenuTrigger>
      <StudioMenu side="top" align="end" className="w-68 max-w-[calc(100vw-2rem)]">
        {setDirector && <>
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px]">Composition</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={director ? "director" : "standard"} disabled={disabled}
              onValueChange={(value) => setDirector(value === "director")}>
              <DropdownMenuRadioItem value="standard" closeOnClick>
                <span className="grid gap-0.5">
                  <span className="font-medium">Standard</span>
                  <span className="text-[11px] leading-4 text-muted-foreground">Contrôle local du cadrage et du lettrage.</span>
                </span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="director" closeOnClick>
                <span className="grid gap-0.5">
                  <span className="flex items-center gap-1 font-medium"><ScanEye className="size-3.5" />Directeur</span>
                  <span className="text-[11px] leading-4 text-muted-foreground">Le modèle de chat vérifie les raccords et ajuste les calques. Le nombre d’appels supplémentaires dépend du rendu.</span>
                </span>
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="mx-1 my-1" />
        </>}
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px]">Mode d’application</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={direct ? "auto" : "preview"}
            disabled={disabled}
            onValueChange={(value) => onChange(value === "auto")}
          >
            <DropdownMenuRadioItem value="preview" closeOnClick>
              <Eye aria-hidden="true" />
              <span className="grid gap-0.5">
                <span className="font-medium">Aperçu</span>
                <span className="text-[11px] leading-4 text-muted-foreground">
                  Vous vérifiez la proposition avant de l’appliquer.
                </span>
              </span>
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="auto" closeOnClick>
              <Zap aria-hidden="true" className="text-primary" />
              <span className="grid gap-0.5">
                <span className="font-medium">Automatique</span>
                <span className="text-[11px] leading-4 text-muted-foreground">
                  L’agent applique sa proposition si le projet n’a pas changé.
                </span>
              </span>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1" />
        <p className="px-2 py-1 text-[11px] leading-4 text-muted-foreground">
          Les images et les modifications de Trame et des fiches nécessitent votre accord.
        </p>
      </StudioMenu>
    </DropdownMenu>
  );
}
