import { useEffect, useRef, useState } from "react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { Image, ImagePlus, LoaderCircle, UserRound } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { SettingsCard, settingsAction } from "./settings-card";

const maxImageSize = 5 * 1024 * 1024;

export default function ProfileImageCard({ image }: { image: string | undefined }) {
  const generateAvatarUploadUrl = useMutation(api.r2.generateAvatarUploadUrl);
  const syncMetadata = useMutation(api.r2.syncMetadata);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadInProgress = useRef(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<string>();

  const remoteImage = image?.startsWith("https://") || image?.startsWith("http://") ? image : undefined;
  const metadata = useQuery(api.r2.getMetadata, image && !remoteImage ? { key: image } : "skip");
  const imageUrl = preview ?? remoteImage ?? metadata?.url;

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
      const { key, url } = await generateAvatarUploadUrl();
      const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("Image upload failed");
      await syncMetadata({ key });
      const { error } = await authClient.updateUser({ image: key });
      if (error) throw new Error(error.message);
      toast.success("Photo de profil mise à jour.");
    } catch {
      setPreview(undefined);
      toast.error("La photo n’a pas pu être enregistrée. Réessayez.");
    } finally {
      uploadInProgress.current = false;
      setIsUploading(false);
    }
  }

  return (
    <SettingsCard
      title="Photo de profil"
      description="Choisissez une image de 5 Mio maximum ou déposez-la dans la zone ci-dessous."
      icon={Image}
    >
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
        className={cn(
          "group flex w-full flex-col items-center gap-4 rounded-sm border border-dashed border-input bg-background px-2 py-6 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait",
          isDragging && "border-primary bg-accent",
        )}
      >
        <span
          className={cn(
            "grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border bg-muted text-muted-foreground",
            isDragging && "border-primary",
          )}
        >
          {imageUrl ? <img src={imageUrl} alt="" className="size-full object-cover" /> : <UserRound aria-hidden="true" className="size-7" />}
        </span>
        <span className={cn(settingsAction, "inline-flex items-center border border-input bg-card group-hover:bg-muted")}>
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
    </SettingsCard>
  );
}
