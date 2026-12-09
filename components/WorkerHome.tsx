"use client";
import Link from "next/link";
import { ArrowRight, Camera, Check, ChevronRight, ClipboardList, FileText, MapPin, Phone, TriangleAlert } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { getPack } from "@/lib/taskpack";
import type {Profile} from "@/lib/worker-profile";

export function WorkerHome({name,profile,callNumber}:{name:string;profile:Profile;callNumber?:string}){
 const {tasks,activeTaskId,setActiveTask,booted,voice}=useAppStore();
 const setStep=useAppStore(s=>s.setCurrentStep);
 const reports=tasks.filter(t=>t.changeRequest||["Expert Review","Reviewed"].includes(t.state));
 const statuses=reports.length>0&&<section className="worker-status"><h2>My report status</h2>{reports.map(t=>{
   const request=t.state==="Reviewed"?undefined:t.changeRequest;
   const step=request&&getPack(t.packId).steps.find(s=>s.id===request.stepId);
   return <article key={t.id}><div><small>{request?"Change requested":t.state==="Reviewed"?"Reviewed":"Awaiting review"}</small><h3>{t.title}</h3>{request&&<p>{request.note}</p>}</div>{request&&step?<Link href="/app/copilot" onClick={()=>{setActiveTask(t.id);setStep(t.id,step.id);}}>Fix step {step.order} →</Link>:<Link href={"/app/dossiers/"+t.id}>View report →</Link>}</article>;
 })}</section>;
 const open=tasks.filter(t=>!["Reviewed","Expert Review"].includes(t.state));
 const task=open.find(t=>t.id===activeTaskId)??open[0];
 if(!task) return <section className="field-desk"><h1>{booted?"No open assignments":"Loading your assignment…"}</h1><Link className="text-link" href="/app/tasks">View my tasks <ArrowRight size={16}/></Link>{statuses}</section>;
 const pack=getPack(task.packId);
 const step=pack.steps.find(s=>s.id===task.currentStepId)??pack.steps[0];
 const done=pack.steps.filter(s=>task.stepStatus[s.id]==="completed").length;
 const conflicts=task.conflicts.filter(c=>!c.resolved).length;
 const hindi=voice.lang==="hi-IN";
 const activate=()=>setActiveTask(task.id);
 return <div className="field-desk"><header><div><small className="section-label">Field workspace</small><h1>{name.split(" ")[0]}’s assignment</h1></div><Link href="/app/tasks">My tasks <ChevronRight size={15}/></Link></header>{statuses}
 <section className="assignment-sheet"><div className="assignment-strip"><span><ClipboardList size={16}/>{task.code}</span><span>{task.synthetic?"Practice task":task.state}</span></div>
 <div className="assignment-body"><div><p className="section-label">Your checklist</p><h2>{task.title}</h2><p className="site-location"><MapPin size={16}/>{task.site}</p><div className="completion-track" aria-label={done+" of "+pack.steps.length+" steps complete"}>{pack.steps.map(s=><i key={s.id} data-complete={task.stepStatus[s.id]==="completed"}/>)}</div><small>{done} of {pack.steps.length} steps complete</small></div>
 <article className="next-field-step"><small>STEP {step.order} · UP NEXT</small><h3>{hindi?step.titleHi:step.title}</h3>{profile.guidance==="Guide me step by step"&&<p>{hindi?step.instructionHi:step.instruction}</p>}<Link className="worker-button" href="/app/copilot" onClick={activate}>Open checklist <ArrowRight size={17}/></Link></article></div></section>
 <div className="field-tools"><section><Camera/><h3>Evidence for this step</h3><p>{step.evidenceRequired.map(e=>e.label).join(" · ")||"Follow the checklist prompt to record your observation."}</p><Link href="/app/evidence" onClick={activate}>View captured evidence <ChevronRight size={15}/></Link></section>
 <section><FileText/><h3>My task report</h3><p>{conflicts?conflicts+" unresolved "+(conflicts===1?"conflict":"conflicts")+" to check before handoff.":"Check observations and missing evidence before handoff."}</p><Link href={"/app/dossiers/"+task.id} onClick={activate}>Preview report <ChevronRight size={15}/></Link></section></div>
 <div className="field-call"><Phone size={21}/><div><strong>Call the voice copilot</strong><p>{callNumber?"Start a phone call with the Bolna assistant.":"Bolna calls are awaiting connection. Use the checklist for voice or typed notes."}</p></div>{callNumber&&<a className="worker-button" href={"tel:"+callNumber}>Call now</a>}</div></div>;
}
