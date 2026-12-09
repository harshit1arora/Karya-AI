"use client";
import Link from "next/link";
import type {Profile} from "@/lib/worker-profile";
import {useAppStore} from "@/store/useAppStore";
import {getPack} from "@/lib/taskpack";
import {ArrowRight,MapPin} from "lucide-react";
export function WorkerHome({name,profile}:{name:string;profile:Profile}){
 const {tasks,activeTaskId,setActiveTask,booted}=useAppStore();
 const open=tasks.filter(t=>!["Reviewed","Expert Review"].includes(t.state));
 const task=open.find(t=>t.id===activeTaskId)||open[0];
 const step=task&&getPack(task.packId).steps.find(s=>s.id===task.currentStepId);
 return <div className="desk"><small className="section-label">{profile.profession}</small><h1>Hello, {name.split(" ")[0]}</h1><p className="desk-sub">Your fieldwork starts here.</p>{task?<section className="current-job"><div><div className="job-label">Current task</div><h2>{task.title}</h2><p><MapPin size={16}/>{task.site}</p>{profile.guidance==="Guide me step by step"&&<p className="mt-4">Next step · {step?.title||"Open your checklist"}</p>}<Link className="worker-button" href="/app/copilot" onClick={()=>setActiveTask(task.id)}>Open checklist <ArrowRight size={16}/></Link></div></section>:<p>{booted?"No open tasks right now.":"Loading tasks…"}</p>}<Link className="text-link" href="/app/tasks">View all my tasks <ArrowRight size={16}/></Link></div>;
}
