import "server-only";
import {currentWorker} from "./account";
export function canReview(user:NonNullable<ReturnType<typeof currentWorker>>){
 const allowed=(process.env.KARYA_REVIEWER_EMAILS||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean);
 return !!user.verifiedEmail && allowed.includes(user.verifiedEmail.toLowerCase());
}
