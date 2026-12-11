import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, LibraryBig, LogOut, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";

import { Button } from "./ui/button";
import "./user-menu.css";

const actionClassName = "min-h-10 cursor-pointer gap-3 rounded-lg px-3 text-sm font-medium";

export default function UserMenu({ guest = null }: { guest?: ReactNode }) {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (!session?.user) return guest;

  const { name, email } = session.user;
  const displayName = name.trim() || "Mon compte";
  const initial = Array.from(name.trim() || email)[0]?.toLocaleUpperCase("fr") ?? "?";

  async function signOut() {
    setSigningOut(true);
    try {
      const { error } = await authClient.signOut();
      if (error) {
        toast.error("Impossible de vous déconnecter. Réessayez.");
        return;
      }
      await navigate({ to: "/", replace: true, reloadDocument: true });
    } catch {
      toast.error("Impossible de vous déconnecter. Réessayez.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Menu du compte de ${displayName}`}
        render={
          <Button
            type="button"
            variant="outline"
            className="account-menu-trigger h-8 max-w-28 cursor-pointer gap-1.5 rounded-full py-0.5 pr-2 pl-1 transition-colors sm:h-10 sm:max-w-44 sm:gap-2 sm:py-1 sm:pr-3"
          />
        }
      >
        <span aria-hidden="true" className="account-menu-initial grid size-6 shrink-0 place-items-center rounded-full text-sm font-extrabold sm:size-7">
          {initial}
        </span>
        <span className="hidden min-w-0 truncate text-xs font-bold min-[360px]:block sm:text-sm">{displayName}</span>
        <ChevronDown aria-hidden="true" className="account-menu-chevron size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        lang="fr"
        className="account-menu-panel w-72 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="account-menu-summary space-y-0.5 rounded-[0.65rem] px-3 py-2.5">
            <p className="text-base font-extrabold leading-tight break-words text-foreground">{displayName}</p>
            <p className="text-xs leading-5 break-all text-muted-foreground">{email}</p>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1.5" />
        <DropdownMenuGroup aria-label="Actions du compte">
          <DropdownMenuItem render={<Link to="/mes-creations" />} className={actionClassName}>
            <LibraryBig aria-hidden="true" className="size-[17px]" />
            Mes créations
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link to="/settings" />} className={actionClassName}>
            <SlidersHorizontal aria-hidden="true" className="size-[17px]" />
            Paramètres
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1.5" />
        <DropdownMenuItem
          variant="destructive"
          closeOnClick={false}
          disabled={signingOut}
          onClick={() => void signOut()}
          className={actionClassName}
        >
          <LogOut aria-hidden="true" className="size-[17px]" />
          {signingOut ? "Déconnexion…" : "Se déconnecter"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
