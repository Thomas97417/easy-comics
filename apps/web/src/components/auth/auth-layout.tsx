import { Outlet } from "@tanstack/react-router";

export function AuthLayout() {
  return (
    <main className="mx-auto grid w-full max-w-[74rem] flex-1 items-center px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-2 lg:gap-16 lg:px-10">
      <div className="mx-auto w-full max-w-[26rem] lg:col-start-2 lg:row-start-1">
        <Outlet />
      </div>
      <img
        className="hidden w-full rounded-md lg:col-start-1 lg:row-start-1 lg:block"
        src="/comic/envol.webp"
        alt="Un train longe la côte. Un pilote regarde un avion s’élancer vers l’horizon."
        width={1122} height={1402} loading="lazy"
      />
    </main>
  );
}
