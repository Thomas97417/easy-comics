import { useEffect, useState } from "react";

export function useObjectUrl(source: Blob | string | undefined) {
  const [objectUrl, setObjectUrl] = useState<{ file: Blob; url: string }>();

  useEffect(() => {
    if (!(source instanceof Blob)) {
      setObjectUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(source);
    setObjectUrl({ file: source, url });
    return () => URL.revokeObjectURL(url);
  }, [source]);

  return typeof source === "string" ? source : objectUrl?.file === source ? objectUrl?.url : undefined;
}
