import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (T | { id: T; name: string })[];
  onChange: (value: T) => void;
}) {
  const items = options.map(option => typeof option === "string" ? { id: option, name: option } : option);
  return (
    <Select value={value} onValueChange={next => { if (next && next !== value) onChange(next); }}>
      <SelectTrigger aria-label={label} className="w-full min-w-0 cursor-pointer rounded-md bg-muted/50">
        <SelectValue className="min-w-0 truncate">{items.find(item => item.id === value)?.name}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="max-w-72 rounded-lg p-1">
        {items.map(item => (
          <SelectItem key={item.id} value={item.id} className="cursor-pointer rounded-md">
            <span className="truncate">{item.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
