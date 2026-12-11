import "server-only";
import { createPersistentRateLimiter } from "@/features/ai/server/persistent-rate-limit";

// 10 uploads per person every 10 minutes: enough to fix a mistake, not enough to fill the bucket.
export const imageUploadLimiter = createPersistentRateLimiter({ name: "image-upload", max: 10, windowMs: 10 * 60 * 1000 });
