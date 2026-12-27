import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

export const viewsAreaSize = "h-56 w-full sm:h-64";

export function ViewsCard({ range, filter, children }: {
  range: ReactNode;
  filter?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="gap-0 rounded-xl border py-0 ring-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-6 sm:pt-5 sm:[.border-b]:pb-5">
        <div>
          <h2 className="comic-type text-2xl sm:text-3xl">Évolution des vues</h2>
          <CardDescription className="mt-1 flex min-h-5 items-center leading-5">{range}</CardDescription>
        </div>
        {filter}
      </CardHeader>
      <CardContent className="min-w-0 p-4 sm:p-6">{children}</CardContent>
    </Card>
  );
}
