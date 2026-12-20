import { sha256 } from "@/lib/sha256";
import { useEffect, useRef, useState } from "react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { ImagePlus, LoaderCircle, UserRound } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useProfileImage } from "@/hooks/use-profile-image";
import { authClient } from "@/lib/auth-client";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { settingsAction } from "./settings-card";

const maxImageSize = 5 * 1024 * 1024;

export default function ProfileImageCard({ image }: { image: string | undefined }) {
  const generateAvatarUploadUrl = useMutation(api.r2.generateAvatarUploadUrl);
  const syncMetadata = useMutation(api.r2.syncMetadata);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadInProgress = useRef(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<string>();

  const profileImage = useProfileImage(image);
  const imageUrl = preview ?? profileImage;

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  async function uploadPhoto(file: File) {
    if (uploadInProgress.current) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choisissez un fichier image.");
      return;
    }
    if (file.size > maxImageSize) {
      toast.error("Choisissez une image de 5 Mio maximum.");
      return;
    }

    uploadInProgress.current = true;
    setIsUploading(true);
    try {
      setPreview(URL.createObjectURL(file));
      const upload = await generateAvatarUploadUrl({
        info: { size: file.size, contentType: file.type, sha256: await sha256(file) },
      });
      const { key, url } = upload;
      const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("Image upload failed");
      if (!("direct" in upload)) await syncMetadata({ key });
      const { error } = await authClient.updateUser({ image: key });
      if (error) throw new Error(error.message);
      toast.success("Photo de profil mise à jour.");
    } catch (error) {
      setPreview(undefined);
      toast.error(comicActionMessage(error, "La photo n’a pas pu être enregistrée. Réessayez."));
    } finally {
      uploadInProgress.current = false;
      setIsUploading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={isUploading}
        onClick={() => fileInput.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) void uploadPhoto(file);
        }}
        className="group flex max-w-full flex-wrap items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring disabled:cursor-wait sm:gap-4"
      >
        <span
          className={cn(
            "grid size-14 shrink-0 place-items-center overflow-hidden rounded-full border bg-muted text-accent-foreground sm:size-16",
            isDragging && "border-primary bg-accent",
          )}
        >
          {imageUrl ? <img src={imageUrl} alt="" className="size-full object-cover" /> : <UserRound aria-hidden="true" className="size-7" />}
        </span>
        <span className={cn(settingsAction, "inline-flex items-center border border-input bg-background group-hover:bg-muted group-disabled:cursor-wait")}>
          {isUploading ? <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" /> : <ImagePlus aria-hidden="true" className="size-4 shrink-0" />}
          {isUploading ? "Envoi de la photo…" : "Changer la photo"}
        </span>
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void uploadPhoto(file);
        }}
      />
    </>
  );
}
