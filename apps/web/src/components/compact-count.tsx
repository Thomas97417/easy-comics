import { compactNumber, fullNumber, isCompactCount } from "@/lib/format-count";

type Props = {
  count: number;
  format?: (count: number, numbers: Intl.NumberFormat) => string;
  title?: string;
};

export function CompactCount({ count, format = (n, numbers) => numbers.format(n), title }: Props) {
  const exact = format(count, fullNumber);
  if (!isCompactCount(count)) return title ? <span title={title}>{exact}</span> : exact;

  return (
    <span title={title ?? exact} className="normal-case">
      <span aria-hidden="true">{format(count, compactNumber)}</span>
      <span className="sr-only">{exact}</span>
    </span>
  );
}
