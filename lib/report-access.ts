import "server-only";
import type { currentWorker } from "./account";
import { isReviewer } from "./reviewer";
export function canReview(
  user: NonNullable<Awaited<ReturnType<typeof currentWorker>>>,
) {
  return isReviewer(user.verifiedEmail, process.env.KARYA_REVIEWER_EMAILS);
}
