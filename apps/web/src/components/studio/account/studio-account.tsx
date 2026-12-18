import { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronUp, CircleAlert, LogIn } from "lucide-react";
import { planNames, type Subscription } from "@/components/subscription/access";
import { percent } from "@/components/subscription/usage";
import { buckets, quotaNames, UsageRing, type Bucket } from "@/components/subscription/usage-ring";
import { ProfileAvatar } from "@/components/thumbnail";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfileImage } from "@/hooks/use-profile-image";
import { exhaustedQuotas } from "@/lib/comic/agent/limits";
import { useStudioAgent } from "../agent/studio-agent";
import type { useAgentConversations } from "../agent/use-agent-conversations";
import { AccountDetails } from "./account-details";

export type AccountProps = {
  draftKey: string;
  agent: Pick<ReturnType<typeof useAgentConversations>, "current" | "selected" | "draftId" | "conversations">;
};

function QuotaPreview({ sub }: { sub: Subscription }) {
  return (
    <TooltipContent align="start" sideOffset={10}
      className="grid w-52 gap-1.5 rounded-xl bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-border [&>[data-side]]:bg-popover">
      <strong className="font-semibold">Limites Trame restantes</strong>
      {buckets.map((bucket) => (
        <span key={bucket} className="flex items-center gap-2">
          <UsageRing subscription={sub} single={bucket} />
          {quotaNames[bucket]}
          <span className="ml-auto font-medium tabular-nums">{percent(sub[bucket])}</span>
        </span>
      ))}
    </TooltipContent>
  );
}

function GuestAccount() {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <Link to="/sign-in" search={{ retour: returnTo }}
      className="flex min-h-12 items-center gap-2.5 rounded-lg px-2 text-xs font-medium hover:bg-muted">
      <LogIn className="size-4 text-muted-foreground" aria-hidden="true" /> Se connecter à Trame
    </Link>
  );
}

export function StudioAccount(props: AccountProps) {
  const { user, connection, isLoading, isAuthenticated } = useStudioAgent();
  const avatar = useProfileImage(user?.image);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState<Bucket>();
  if (isLoading || (isAuthenticated && (!user || !connection))) {
    return <Skeleton className="h-13 rounded-lg" />;
  }
  if (!user || !connection) return <GuestAccount />;

  const name = user.name?.trim() || "Mon compte";
  const sub = connection.billing?.subscription;
  const plan = sub ? planNames[sub.tier] : "Trame Gratuit";
  const exhausted = sub && exhaustedQuotas(sub);
  const warning = exhausted && (exhausted.chat || exhausted.images);
  return (
    <Popover open={open} onOpenChange={(next) => {
      setOpen(next);
      setHighlight(undefined);
    }}>
      <Tooltip disabled={!sub || open}>
        <TooltipTrigger delay={180} render={
          <PopoverTrigger render={<Button type="button" variant="ghost" />}
            className="h-auto min-h-13 w-full cursor-pointer justify-start gap-2.5 rounded-xl px-2 py-1.5 text-left aria-expanded:bg-muted">
            <ProfileAvatar name={name} src={avatar} className="size-8 bg-accent text-sm text-accent-foreground" />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="truncate text-[13px] font-semibold">{name}</span>
              <span className="truncate text-[11.5px] font-normal text-muted-foreground">{plan}</span>
            </span>
            {sub ? (
              <span className="relative">
                <UsageRing subscription={sub} highlight={highlight} />
                <span className="sr-only">
                  Limites restantes · Assistant {percent(sub.chat)} · Images {percent(sub.images)}
                  {warning && " · Limite atteinte"}
                </span>
                {warning && <CircleAlert aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-background fill-destructive text-destructive-foreground ring-1 ring-background" />}
              </span>
            ) : <ChevronUp aria-hidden="true" className="text-muted-foreground" />}
          </PopoverTrigger>
        } />
        {sub && <QuotaPreview sub={sub} />}
      </Tooltip>
      <PopoverContent side="top" align="start" sideOffset={12} collisionPadding={8}
        className="max-h-(--available-height) w-[21rem] max-w-[calc(100vw-1rem)] gap-0 overflow-y-auto overscroll-contain rounded-2xl p-0 shadow-xl motion-reduce:animate-none [scrollbar-width:thin]">
        <AccountDetails key={props.agent.selected ?? "main"} {...props} onHighlight={setHighlight} />
      </PopoverContent>
    </Popover>
  );
}
