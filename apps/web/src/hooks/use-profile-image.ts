import { isStorageUrl } from "@my-better-t-app/backend/storage/urls";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQuery_experimental as useQuery } from "convex/react";

export function useProfileImage(image?: string | null) {
  const remoteImage = image?.startsWith("https://") || image?.startsWith("http://") ? image : undefined;
  const metadata = useQuery({ query: api.r2.getMetadata, args: image && !remoteImage ? { key: image } : "skip" });
  if (remoteImage) return isStorageUrl(remoteImage) ? undefined : remoteImage;
  return metadata.status === "success" ? metadata.data?.url : undefined;
}
