import { Link, useLocation } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useConvexAuth, useMutation } from "convex/react";
import { Check, Heart, Plus, UserRoundCheck, UserRoundPlus, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { formatComicLikes } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { comicButton } from "./comic-layout";
import { SeriesAlert } from "./series/series-alert";

const actionStyle = cn(comicButton, "max-[380px]:gap-1.5 max-[380px]:px-2.5 max-[380px]:text-xs");

type Props = {
  label: ReactNode;
  active: boolean;
  icon: LucideIcon;
  onClick: () => Promise<unknown>;
  count?: number;
  className?: string;
  featured?: boolean;
};

function CommunityAction({ label, active, icon: Icon, onClick, count, className, featured }: Props) {
  const [pending, setPending] = useState(false);
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: (location) => location.href });
  const variant = active ? "default" : featured ? "brand" : "outline";
  const text = (
    <>
      <Icon aria-hidden="true" className={cn("size-4", active && Icon === Heart && "fill-current")} />
      {label}{count !== undefined && <span className="border-l pl-2 tabular-nums"><CompactCount count={count} title={formatComicLikes(count)} /></span>}
    </>
  );
  if (!isLoading && !isAuthenticated) {
    return (
      <Link to="/sign-in" search={{ retour: returnTo }} className={cn(buttonVariants({ variant }), actionStyle, className)} title="Connectez-vous pour interagir">
        {text}
      </Link>
    );
  }
  return (
    <Button
      type="button" aria-pressed={active} disabled={pending || isLoading} variant={variant}
      className={cn(actionStyle, className)}
      onClick={async () => {
        setPending(true);
        try {
          await onClick();
        } catch (error) {
          toast.error(comicActionMessage(error, "L’action a échoué. Réessayez."));
        } finally {
          setPending(false);
        }
      }}
    >
      {text}
    </Button>
  );
}

export function PublicationLike({ publicationId, liked, count }: { publicationId: Id<"publications">; liked: boolean; count: number }) {
  const like = useMutation(api.comicInteractions.likePublication);
  return <CommunityAction label="J’aime" active={liked} icon={Heart} count={count} onClick={() => like({ publicationId, liked: !liked })} />;
}

export function SeriesActions({ seriesId, liked, following, count, own, className }: {
  seriesId: Id<"series">;
  liked: boolean;
  following: boolean;
  count: number;
  own?: boolean;
  className?: string;
}) {
  const like = useMutation(api.comicInteractions.likeSeries);
  const follow = useMutation(api.comicInteractions.followSeries);
  return (
    <>
      <CommunityAction
        active={liked} icon={Heart} onClick={() => like({ seriesId, liked: !liked })}
        label="J’aime" count={count} className={className}
      />
      <div className="flex items-center gap-2">
        <CommunityAction
          active={following} icon={following ? Check : Plus} label={following ? "Série suivie" : "Suivre"}
          onClick={() => follow({ seriesId, following: !following })} className={className}
        />
        {following && !own && <SeriesAlert seriesId={seriesId} />}
      </div>
    </>
  );
}

export function FollowCreator({ creatorId, viewer, featured, className }: {
  creatorId: Id<"creators">;
  viewer: { following: boolean; own: boolean } | null;
  featured?: boolean;
  className?: string;
}) {
  const follow = useMutation(api.comicInteractions.follow);
  if (viewer?.own) return null;
  const following = !!viewer?.following;
  return (
    <CommunityAction
      label={following ? "Abonné" : "S’abonner"}
      active={following}
      featured={featured}
      className={className}
      icon={following ? UserRoundCheck : UserRoundPlus}
      onClick={() => follow({ creatorId, following: !following })}
    />
  );
}
