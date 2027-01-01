import { Link, useLocation } from "@tanstack/react-router";
import { useContext, type ReactNode } from "react";
import { BrandLink } from "@/components/brand-link";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ProjectTabContext } from "./projects/project-tab";
import { ScriptHeading, ScriptWindow } from "./script/script-window";

export function StudioMessage({ children }: { children: ReactNode }) {
  const script = useContext(ProjectTabContext)?.script;
  if (script && script.view !== "scenario") return (
    <Dialog open onOpenChange={open => { if (!open) script.complete(); }}>
      <ScriptWindow>
        <header className="border-b px-4 py-3"><ScriptHeading title="Changement de chapitre" /></header>
        <div className="grid flex-1 place-items-center bg-surround text-center">
          <div className="space-y-4">{children}</div>
        </div>
      </ScriptWindow>
    </Dialog>
  );
  return (
    <>
      <header className="flex h-14 items-center gap-3 border-b px-2.5 sm:px-5"><SidebarTrigger /><BrandLink compact /></header>
      <main className="grid place-items-center px-6 text-center">
        <div className="space-y-4">{children}</div>
      </main>
    </>
  );
}

export function StudioSignIn() {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <StudioMessage>
      <p>Connectez-vous pour ouvrir vos créations.</p>
      <Link to="/sign-in" search={{ retour: returnTo }} className={buttonVariants()}>Se connecter</Link>
    </StudioMessage>
  );
}
