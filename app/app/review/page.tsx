import {redirect} from "next/navigation";
import {currentWorker} from "@/lib/account";
import {canReview} from "@/lib/report-access";
import {ReviewInbox} from "@/components/ReviewInbox";
export default function Review(){const user=currentWorker();if(!user||!canReview(user))redirect("/app");return <ReviewInbox/>;}
