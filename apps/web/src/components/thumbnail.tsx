import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type ThumbnailProps = {
  src?: string | null;
  className: string;
  fallback: ReactNode;
};

export function Thumbnail({ src, className, fallback }: ThumbnailProps) {
  const [failedImage, setFailedImage] = useState<string>();

  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center overflow-hidden", className)}>
      {src && src !== failedImage ? (
        <img
          src={src} alt="" className="size-full min-h-0 min-w-0 object-cover"
          loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onError={() => setFailedImage(src)}
        />
      ) : fallback}
    </span>
  );
}

export function ProfileAvatar({ name, src, className }: Omit<ThumbnailProps, "fallback"> & { name: string }) {
  return (
    <Thumbnail
      src={src}
      className={cn("rounded-full bg-secondary font-semibold text-secondary-foreground", className)}
      fallback={Array.from(name.trim())[0]?.toLocaleUpperCase("fr") ?? "?"}
    />
  );
}
