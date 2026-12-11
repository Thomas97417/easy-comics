import { Link, Outlet } from "@tanstack/react-router";
import { ArrowUpRight, PanelsTopLeft } from "lucide-react";
import { ModeToggle } from "@/components/mode-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AuthIllustration } from "./auth-illustration";
import "./auth.css";

export function AuthLayout() {
  return (
    <div className="auth-page flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b bg-background">
        <nav
          aria-label="Navigation principale"
          className="mx-auto flex min-h-[4.25rem] max-w-[80rem] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-8 lg:px-10"
        >
          <Link to="/" className="auth-brand inline-flex items-center gap-2.5 text-[15px] font-extrabold tracking-[-0.045em]">
            <span className="auth-brand-mark grid size-8 shrink-0 place-items-center rounded-lg sm:size-9">
              <PanelsTopLeft aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
            </span>
            Easy Comics
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/atelier"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-9 rounded-lg border-input px-2.5 font-bold sm:px-3.5",
              )}
            >
              L’atelier <ArrowUpRight className="hidden min-[375px]:block" aria-hidden="true" />
            </Link>
            <ModeToggle locale="fr" className="size-9 rounded-lg" />
          </div>
        </nav>
      </header>

      <main className="mx-auto grid w-full max-w-[74rem] flex-1 items-center px-5 py-9 sm:px-8 sm:py-12 lg:grid-cols-[1.14fr_1fr] lg:gap-10 lg:px-10 xl:gap-14">
        <div className="auth-card relative isolate mx-auto w-full max-w-[30rem] rounded-2xl bg-card px-5 py-6 sm:rounded-[1.25rem] sm:px-8 sm:py-8 lg:col-start-2 lg:row-start-1">
          <Outlet />
        </div>
        <AuthIllustration />
      </main>
    </div>
  );
}
