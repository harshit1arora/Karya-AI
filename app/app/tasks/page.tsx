"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin } from "lucide-react";
import { getPack } from "@/lib/taskpack";
import { useAppStore } from "@/store/useAppStore";
import type {Task} from "@/lib/types";

function nextStep(task:Task){
 const available=getPack(task.packId).steps.filter(step=>
   !["completed","escalated"].includes(task.stepStatus[step.id]) &&
   step.dependsOn.every(id=>task.stepStatus[id]==="completed")
 );
 return available.find(step=>step.id===task.currentStepId)??available[0];
}

export default function TasksPage(){
 const router=useRouter();
 const {tasks,activeTaskId,setActiveTask,setCurrentStep,setTaskState,voice,booted}=useAppStore();
 const open=tasks.filter(t=>!["Expert Review","Reviewed"].includes(t.state));
 const submitted=tasks.filter(t=>!open.includes(t));
 const active=open.find(t=>t.id===activeTaskId&&nextStep(t))??open.find(t=>nextStep(t))??open[0];
 const ordered=active?[active,...open.filter(t=>t!==active)]:[];
 return <section className="simple-tasks"><h1>My tasks</h1>
 {!ordered.length&&<p>{booted?"You have no open tasks.":"Loading your tasks…"}</p>}
 {ordered.map((task,i)=>{
   const step=nextStep(task);
   const fresh=task.state==="Assigned"&&!Object.values(task.stepStatus).some(status=>status!=="not-started");
   return <article key={task.id} className={i===0?"task-first":""}>
    <div><small className="section-label">{i===0?"Up next":"Also assigned"}{task.synthetic?" · Practice":""}</small><h2>{task.title}</h2>
    <p className="site-location"><MapPin size={15}/>{task.site}</p>
    <p className="next-action">{step?(voice.lang==="hi-IN"?step.titleHi:step.title):"Check your report for handoff."}</p></div>
    {step?<button className="worker-button" onClick={()=>{
       setActiveTask(task.id);
       setCurrentStep(task.id,step.id);
       if(task.state==="Assigned")setTaskState(task.id,"In Progress");
       router.push("/app/copilot");
    }}>{fresh?"Start":"Continue"} <ArrowRight size={16}/></button>:<Link className="worker-button" href={"/app/dossiers/"+task.id}>Open report</Link>}
   </article>;
 })}
 {submitted.length>0&&<details><summary>Submitted tasks ({submitted.length})</summary>{submitted.map(task=><Link key={task.id} href={"/app/dossiers/"+task.id}>{task.title}<span>{task.state==="Reviewed"?"Reviewed":"Awaiting review"}</span></Link>)}</details>}
 </section>;
}
