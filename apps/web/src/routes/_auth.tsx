import { createFileRoute, redirect } from "@tanstack/react-router";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import { AuthLayout } from "@/components/auth/auth-layout";
import { authReturnPath } from "@/lib/auth-return";

export const Route = createFileRoute("/_auth")({
  beforeLoad: ({ context, location }) => {
    if (context.isAuthenticated) {
      const returnTo = new URLSearchParams(location.searchStr).get("retour");
      throw redirect({ href: authReturnPath(returnTo) ?? "/" });
    }
  },
  component: AuthLayout,
});
