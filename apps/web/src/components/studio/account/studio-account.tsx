import { useRef, useState, type ComponentProps, type RefObject } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronUp, LogIn } from "lucide-react";
import { planNames } from "@/components/subscription/access";
import { percent, ResetTime } from "@/components/subscription/usage";
import { UsageRing } from "@/components/subscription/usage-ring";
import { ProfileAvatar } from "@/components/thumbnail";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfileImage } from "@/hooks/use-profile-image";
import { money } from "@/lib/comic/agent/costs";
import { useStudioAgent } from "../agent/studio-agent";
import { AccountDetails } from "./account-details";
import { AccountDropZone } from "./account-drop-zone";
import { BalanceLabel, useOpenRouterBalance } from "./openrouter-balance";

const accountSurface = "w-(--anchor-width) max-w-screen rounded-tr-xl border-t border-r bg-popover text-popover-foreground shadow-lg ring-0 duration-100 motion-reduce:animate-none";

function GuestAccount() {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <Link to="/sign-in" search={{ retour: returnTo }}
      className="flex min-h-12 items-center gap-2.5 rounded-lg px-2 text-xs font-medium hover:bg-muted">
      <LogIn className="size-4 text-muted-foreground" aria-hidden="true" /> Se connecter à Trame
    </Link>
  );
}

export function StudioAccount(props: Pick<ComponentProps<typeof AccountDropZone>, "readOnly" | "importImages">) {
  const bar = useRef<HTMLDivElement>(null);
  return (
    <AccountDropZone ref={bar} {...props}>
      <AccountButton anchor={bar} />
    </AccountDropZone>
  );
}

function AccountButton({ anchor }: { anchor: RefObject<HTMLDivElement | null> }) {
  const { user, connection, isLoading, isAuthenticated } = useStudioAgent();
  const balance = useOpenRouterBalance();
  const avatar = useProfileImage(user?.image);
  const [open, setOpen] = useState(false);
  if (isLoading || (isAuthenticated && (!user || !connection))) {
    return <Skeleton className="h-13 rounded-lg" />;
  }
  if (!user || !connection) return <GuestAccount />;

  const name = user.name?.trim() || "Mon compte";
  const subscription = connection.billing?.subscription;
  const plan = subscription ? planNames[subscription.tier] : "Trame Gratuit";
  // An older Convex deployment has no shared balance. Its two percentages cannot be added.
  const sub = subscription?.usage ? subscription : undefined;
  const position = {
    anchor, side: "top", sideOffset: 0, align: "start", collisionPadding: 0,
    collisionAvoidance: { side: "none", align: "none" },
  } as const;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip disabled={(!sub && !balance.data) || open}>
        <TooltipTrigger delay={180} render={
          <PopoverTrigger render={<Button type="button" variant="ghost" />}
            className="h-auto min-h-13 w-full cursor-pointer justify-start gap-2.5 rounded-xl px-2 py-1.5 text-left aria-expanded:bg-muted">
            <ProfileAvatar name={name} src={avatar} className="size-8 bg-accent text-sm text-accent-foreground" />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="truncate text-[13px] font-semibold">{name}</span>
              <span className="truncate text-[11.5px] font-normal text-muted-foreground">{plan}</span>
            </span>
            {balance.data ? <BalanceLabel remaining={balance.data.remaining} /> :
              sub ? <UsageRing subscription={sub} /> : <ChevronUp aria-hidden="true" className="text-muted-foreground" />}
          </PopoverTrigger>
        } />
        {(balance.data || sub) && (
          <TooltipContent {...position} showArrow={false} className={`${accountSurface} grid gap-1.5 px-3.5 py-3`}>
            {balance.data && <strong className="font-semibold tabular-nums">Solde OpenRouter · {money(balance.data.remaining)}</strong>}
            {sub && (
              <>
                <strong className="font-semibold tabular-nums">Quota Trame · {percent(sub.remaining)} restants</strong>
                <ResetTime subscription={sub} />
              </>
            )}
          </TooltipContent>
        )}
      </Tooltip>
      <PopoverContent {...position}
        className={`${accountSurface} max-h-(--available-height) gap-0 overflow-y-auto overscroll-contain p-0 [scrollbar-width:thin]`}>
        <AccountDetails balance={balance} />
      </PopoverContent>
    </Popover>
  );
}
