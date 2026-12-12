import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="Trame, accueil"
      activeOptions={{ exact: true }}
      className={cn(
        "comic-type inline-flex shrink-0 items-center gap-[0.18em] focus-visible:outline-2 focus-visible:outline-offset-4",
        compact ? "text-[1.65rem]" : "text-[1.8rem] sm:text-[2.1875rem]",
      )}
    >
      <img src="/trame.svg" width={44} height={36} className="w-[1.04em]" alt="" />
      <span className={cn("brand-name", compact && "hidden min-[510px]:block")}>Trame</span>
    </Link>
  );
}
