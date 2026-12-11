import { Outlet } from "@tanstack/react-router";
import { AuthIllustration } from "./auth-illustration";
import "./auth.css";

export function AuthLayout() {
  return (
    <div className="auth-page flex flex-1 flex-col">
      <main className="mx-auto grid w-full max-w-[74rem] flex-1 items-center px-5 py-9 sm:px-8 sm:py-12 lg:grid-cols-[1.14fr_1fr] lg:gap-10 lg:px-10 xl:gap-14">
        <div className="auth-card relative isolate mx-auto w-full max-w-[30rem] rounded-2xl bg-card px-5 py-6 sm:rounded-[1.25rem] sm:px-8 sm:py-8 lg:col-start-2 lg:row-start-1">
          <Outlet />
        </div>
        <AuthIllustration />
      </main>
    </div>
  );
}
