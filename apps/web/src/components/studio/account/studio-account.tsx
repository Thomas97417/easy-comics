import { useRef, useState, type ComponentProps, type RefObject } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronUp, LogIn } from "lucide-react";
import { initialModelOptions, modelProviders, providerNames } from "@my-better-t-app/backend/agent/models";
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
import { cn } from "@/lib/utils";
import { useStudioAgent } from "../agent/studio-agent";
import type { useAgentConversations } from "../agent/use-agent-conversations";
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

type Selection = Pick<ReturnType<typeof useAgentConversations>, "current" | "selected">;
type Props = Pick<ComponentProps<typeof AccountDropZone>, "readOnly" | "importImages"> & { selection: Selection };

function useAccountProviders({ current, selected }: Selection) {
  const { connections, draft, turnProvider } = useStudioAgent();
  const settings = draft && draft.id === selected ? draft.settings : initialModelOptions(connections);
  const { chat, images } = { ...(current?.providers ?? modelProviders(settings)), ...turnProvider };
  const usesTrame = chat === "trame" || images === "trame";
  const usesOpenRouter = chat === "openrouter" || images === "openrouter";
  const direct = usesTrame || usesOpenRouter ? [] : [...new Set([chat, images])].filter(provider => connections[provider]);
  return { usesTrame, usesOpenRouter, trameFirst: usesTrame && chat !== "openrouter", direct };
}

export function StudioAccount({ selection, ...props }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  return (
    <AccountDropZone ref={bar} {...props}>
      <AccountButton anchor={bar} selection={selection} />
    </AccountDropZone>
  );
}

function AccountButton({ anchor, selection }: { anchor: RefObject<HTMLDivElement | null>; selection: Selection }) {
  const { user, connection, isLoading, isAuthenticated } = useStudioAgent();
  const { usesTrame, usesOpenRouter, trameFirst, direct } = useAccountProviders(selection);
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
  const credits = usesOpenRouter ? balance.data : null;
  // An older Convex deployment has no shared balance. Its two percentages cannot be added.
  const sub = usesTrame && subscription?.usage ? subscription : undefined;
  const mixed = !!sub && !!credits;
  const hasIndicator = !!sub || !!credits || direct.length > 0;
  const avatarSize = !mixed ? "size-8 text-sm" : sub.topup ? "size-5 text-xs" : "size-7 text-sm";
  const profile = <ProfileAvatar name={name} src={avatar}
    className={cn("bg-accent text-accent-foreground", avatarSize)} />;
  const position = {
    anchor, side: "top", sideOffset: 0, align: "start", collisionPadding: 0,
    collisionAvoidance: { side: "none", align: "none" },
  } as const;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip disabled={!hasIndicator || open}>
        <TooltipTrigger delay={180} render={
          <PopoverTrigger render={<Button type="button" variant="ghost" />}
            className="h-auto min-h-13 w-full cursor-pointer justify-start gap-2 rounded-xl px-2 py-1.5 text-left aria-expanded:bg-muted">
            {mixed ? <UsageRing subscription={sub}>{profile}</UsageRing> : profile}
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="truncate text-[13px] font-semibold">{name}</span>
              <span className="truncate text-[11.5px] font-normal text-muted-foreground">{plan}</span>
            </span>
            {credits && <BalanceLabel remaining={credits.remaining} />}
            {sub && !credits && <UsageRing subscription={sub} />}
            {direct.map(provider => (
              <img key={provider} src={`/providers/${provider}.svg`} alt={providerNames[provider]}
                className={cn("size-6 shrink-0", provider === "openai" && "dark:invert")} />
            ))}
            {!hasIndicator && <ChevronUp aria-hidden="true" className="text-muted-foreground" />}
          </PopoverTrigger>
        } />
        {hasIndicator && (
          <TooltipContent {...position} showArrow={false} className={`${accountSurface} grid gap-1.5 px-3.5 py-3`}>
            {direct.map((provider, index) => (
              <strong key={provider} className="font-semibold">
                {direct.length === 1 ? "Clé API" : index === 0 ? "Assistant" : "Images"} · {providerNames[provider]}
              </strong>
            ))}
            {credits && <strong className="font-semibold tabular-nums">
              {mixed ? (trameFirst ? "Images" : "Assistant") : "Solde"} OpenRouter · {money(credits.remaining)}
            </strong>}
            {sub && (
              <>
                <strong className="font-semibold tabular-nums">
                  {mixed ? (trameFirst ? "Assistant" : "Images") : "Quota mensuel"} Trame · {percent(sub.remaining)} restants
                </strong>
                {sub.topup && <strong className="font-semibold text-teal-700 tabular-nums dark:text-teal-400">
                  Recharges · {percent(sub.topup.remaining)} restants
                </strong>}
                <ResetTime subscription={sub} />
              </>
            )}
          </TooltipContent>
        )}
      </Tooltip>
      <PopoverContent {...position}
        className={`${accountSurface} max-h-(--available-height) gap-0 overflow-y-auto overscroll-contain p-0 [scrollbar-width:thin]`}>
        <AccountDetails balance={balance} trameFirst={trameFirst} />
      </PopoverContent>
    </Popover>
  );
}
