import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function TopupLink({ featured = true }: { featured?: boolean }) {
  return (
    <Link to="/settings" search={{ section: "subscription" }} hash="recharges" target="_blank" rel="noopener"
      className={cn("inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold",
        featured ? "bg-brand text-brand-foreground hover:bg-brand/90" : "border hover:bg-muted")}>
      Acheter une recharge <ArrowUpRight aria-hidden="true" className="size-3.5" />
      <span className="sr-only">(nouvel onglet)</span>
    </Link>
  );
}
