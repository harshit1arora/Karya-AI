import "server-only";
import {currentWorker} from "./account";
export function canReview(user:NonNullable<ReturnType<typeof currentWorker>>){
 const allowed=(process.env.KARYA_REVIEWER_EMAILS||"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean);
 // Google-verified email, or the email of a password account (an email can only be
 // registered once, so create the reviewer account before listing its email here)
 const email=(user.verifiedEmail||user.accountEmail||"").toLowerCase();
 return !!email && allowed.includes(email);
}
