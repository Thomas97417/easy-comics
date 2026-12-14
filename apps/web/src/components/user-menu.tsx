import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { AccountMenuContent } from "@/components/account-menu-content";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useProfileImage } from "@/hooks/use-profile-image";
import { authClient } from "@/lib/auth-client";

import { Button } from "./ui/button";
import "./user-menu.css";

const actionClassName = "min-h-10 cursor-pointer gap-3 rounded-lg px-3 text-sm font-medium";

export default function UserMenu({ guest = null }: { guest?: ReactNode }) {
  const { data: session } = authClient.useSession();
  const imageUrl = useProfileImage(session?.user.image);
  const [failedImage, setFailedImage] = useState<string>();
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
            size="icon"
            className="size-10 rounded-full sm:size-11"
          />
        }
      >
        <span aria-hidden="true" className="grid size-7 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground sm:size-8">
          {imageUrl && imageUrl !== failedImage
            ? <img src={imageUrl} alt="" className="size-full object-cover" onError={() => setFailedImage(imageUrl)} />
            : initial}
        </span>
      </DropdownMenuTrigger>
      <AccountMenuContent className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="account-menu-summary relative isolate space-y-0.5 overflow-hidden rounded-[0.625rem] bg-muted px-3 py-2.5">
            <p className="text-base leading-tight font-extrabold wrap-anywhere text-foreground">{displayName}</p>
            <p className="text-xs leading-5 wrap-anywhere text-muted-foreground">{email}</p>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1.5" />
        <DropdownMenuGroup aria-label="Actions du compte">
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
      </AccountMenuContent>
    </DropdownMenu>
  );
}
