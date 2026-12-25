import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";
import { DayPicker } from "react-day-picker";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const navigation = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "size-(--cell-size) cursor-pointer rounded-md aria-disabled:cursor-default aria-disabled:opacity-30",
);

export function Calendar({ className, classNames, components, showOutsideDays = true, ...props }: ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      data-slot="calendar"
      showOutsideDays={showOutsideDays}
      className={cn("w-fit p-3 [--cell-size:min(2.375rem,calc((100vw-3.5rem)/7))]", className)}
      classNames={{
        months: "relative flex flex-col gap-4 md:flex-row",
        month: "flex flex-col gap-2",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous: navigation,
        button_next: navigation,
        month_caption: "flex h-(--cell-size) items-center justify-center px-(--cell-size)",
        caption_label: "text-sm font-bold select-none first-letter:uppercase",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-(--cell-size) py-1 text-xs font-medium text-muted-foreground",
        week: "mt-0.5 flex",
        day: "group/day size-(--cell-size) p-0 text-center",
        day_button: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "size-full cursor-pointer rounded-md text-sm tabular-nums hover:bg-accent hover:text-accent-foreground",
          "group-data-[today]/day:border-primary/60 group-data-[today]/day:font-bold",
          "group-data-[selected]/day:bg-brand group-data-[selected]/day:font-bold group-data-[selected]/day:text-brand-foreground",
          "focus-visible:relative focus-visible:z-10 focus-visible:ring-2",
        ),
        outside: "text-muted-foreground",
        disabled: "text-muted-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className }) => {
          const Icon = orientation === "left" ? ChevronLeft : orientation === "right" ? ChevronRight : ChevronDown;
          return <Icon className={cn("size-4", className)} aria-hidden="true" />;
        },
        ...components,
      }}
      {...props}
    />
  );
}
