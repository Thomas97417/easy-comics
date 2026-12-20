// Une ancienne URL publique peut aussi avoir été enregistrée comme photo de profil.
export function isStorageUrl(value: string) {
  try {
    return /^\/api\/storage(?:\/|$)/i.test(new URL(value).pathname);
  } catch {
    return false;
  }
}
