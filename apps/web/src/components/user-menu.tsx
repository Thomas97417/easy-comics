import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link, useNavigate } from "@tanstack/react-router";
import { useConvexAuth, useQuery } from "convex/react";
import { Library, LogOut, SlidersHorizontal, UserRound } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { AccountMenuContent } from "@/components/account-menu-content";
import { ProfileAvatar } from "@/components/thumbnail";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { useProfileImage } from "@/hooks/use-profile-image";
import { authClient } from "@/lib/auth-client";

import "./user-menu.css";

const actionClassName = "min-h-10 cursor-pointer gap-3 rounded-lg px-3 text-sm font-medium";

function ProfileMenuItem() {
  const { isAuthenticated } = useConvexAuth();
  const creatorId = useQuery(api.comicCreators.myCreatorId, isAuthenticated ? {} : "skip");
  let link;
  if (creatorId) link = <Link to="/createurs/$creatorId" params={{ creatorId }} />;
  else if (creatorId === null) link = <Link to="/settings" search={{}} />;

  return (
    <DropdownMenuItem render={link} disabled={!link} className={actionClassName}>
      <UserRound aria-hidden="true" className="size-[17px]" />
      Mon profil
    </DropdownMenuItem>
  );
}

export default function UserMenu({ guest = null }: { guest?: ReactNode }) {
  const { data: session } = authClient.useSession();
  const imageUrl = useProfileImage(session?.user.image);
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (!session?.user) return guest;

  const { name, email } = session.user;
  const displayName = name.trim() || "Mon compte";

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
        className="group grid size-10 place-items-center hover:opacity-80 focus-visible:outline-none sm:size-11"
      >
        <ProfileAvatar
          name={name.trim() || email}
          src={imageUrl}
          className="size-7 text-sm group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-ring sm:size-8"
        />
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
          <ProfileMenuItem />
          <DropdownMenuItem render={<Link to="/bibliotheque" />} className={actionClassName}>
            <Library aria-hidden="true" className="size-[17px]" />
            Ma bibliothèque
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
      </AccountMenuContent>
    </DropdownMenu>
  );
}
