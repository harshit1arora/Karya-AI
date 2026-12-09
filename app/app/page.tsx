import {redirect} from "next/navigation";
import {currentWorker} from "@/lib/account";
import {profileFor} from "@/lib/worker-profile";
import {WorkerHome} from "@/components/WorkerHome";
export default async function Home(){
 const worker=currentWorker();if(!worker) redirect("/login");
 const profile=await profileFor(worker.id);if(!profile) redirect("/setup");
 return <WorkerHome name={worker.name} profile={profile}/>;
}
