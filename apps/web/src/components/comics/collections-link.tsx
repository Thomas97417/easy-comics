import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

export function CollectionsLink({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      to="/tags" preload={false} onClick={onClick}
      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-sm text-xs font-bold hover:text-primary focus-visible:outline-2 pointer-coarse:min-h-11"
    >
      Collections <ArrowUpRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}
