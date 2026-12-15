// Leave space for base64 encoding in the 5 MiB limit on Node action arguments.
export const maxDictationBytes = 3 * 1024 * 1024;
export const maxDictationSeconds = 120;
export type DictationFormat = "webm" | "mp4" | "ogg";
