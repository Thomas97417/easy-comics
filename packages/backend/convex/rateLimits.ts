import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

function perMinute(rate: number, capacity: number) {
  return { kind: "token bucket", rate, period: MINUTE, capacity } as const;
}

const authLimits = {
  "/sign-in/email": perMinute(6, 5),
  "/sign-up/email": perMinute(2, 3),
  "/send-verification-email": perMinute(1, 2),
  "/request-password-reset": perMinute(1, 2),
};

export function isLimitedAuthPath(path: string): path is keyof typeof authLimits {
  return Object.keys(authLimits).includes(path);
}

const fileLimits = {
  stageThumbnail: perMinute(24, 12),
  stageDraft: perMinute(12, 5),
  stagePublication: perMinute(4, 3),
  stageAgent: perMinute(48, 16),
  saveDraft: perMinute(12, 5),
  publish: perMinute(4, 3),
  downloadDraft: perMinute(60, 20),
  agentUpload: perMinute(48, 16),
  // Plusieurs illustrations d’une même réponse peuvent se charger en parallèle.
  agentDownload: { ...perMinute(240, 80), shards: 8 },
};

export type FileOperation = keyof typeof fileLimits;

export const rateLimiter = new RateLimiter(components.rateLimiter, {
  ...authLimits,
  ...fileLimits,
  comment: perMinute(6, 3),
  reaction: perMinute(60, 15),
  createSeries: perMinute(6, 5),
  creatorEdit: perMinute(20, 8),
  chapterView: perMinute(300, 100),
  reading: perMinute(300, 100),

  r2Upload: perMinute(10, 5),
  r2Sync: perMinute(20, 10),

  openRouterConnect: perMinute(5, 3),
  // Limite les lectures du solde pendant les appels successifs du chat et les illustrations.
  openRouterBalance: perMinute(30, 20),
  billing: perMinute(6, 3),
  agentDictation: perMinute(12, 6),
  agentRequest: perMinute(12, 6),
  agentEdit: perMinute(40, 12),
});
