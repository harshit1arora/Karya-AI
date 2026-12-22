import {redirect} from "next/navigation";
import {currentWorker} from "@/lib/account";
import {profileFor} from "@/lib/worker-profile";
import {WorkerHome} from "@/components/WorkerHome";
export default async function Home(){
 const worker=await currentWorker();if(!worker) redirect("/login");
 const profile=await profileFor(worker.id);if(!profile) redirect("/setup");
 const number=process.env.BOLNA_INBOUND_NUMBER?.trim();
 return <WorkerHome callNumber={number && /^\+[1-9]\d{6,14}$/.test(number)?number:undefined} name={profile.displayName || worker.name} profile={profile}/>;
}
