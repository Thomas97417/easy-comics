import { createFileRoute, redirect } from "@tanstack/react-router";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import { AuthLayout } from "@/components/auth/auth-layout";

export const Route = createFileRoute("/_auth")({
  beforeLoad: ({ context }) => {
    if (context.isAuthenticated) throw redirect({ to: "/dashboard" });
  },
  component: AuthLayout,
});
