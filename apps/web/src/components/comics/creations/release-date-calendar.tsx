import { addDays, startOfToday } from "date-fns";
import { fr } from "react-day-picker/locale/fr";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";

export default function ReleaseDateCalendar({ day, onSelect }: { day?: Date; onSelect: (day: Date) => void }) {
  const today = startOfToday();
  return (
    <>
      <Calendar
        mode="single" required autoFocus fixedWeeks locale={fr}
        startMonth={today} defaultMonth={day} disabled={{ before: today }}
        selected={day} onSelect={onSelect}
      />
      <div className="grid grid-cols-2 gap-2 border-t p-2">
        <Button type="button" variant="ghost" className="h-9 rounded-md font-semibold" onClick={() => onSelect(today)}>
          Aujourd’hui
        </Button>
        <Button type="button" variant="ghost" className="h-9 rounded-md font-semibold" onClick={() => onSelect(addDays(today, 1))}>
          Demain
        </Button>
      </div>
    </>
  );
}
