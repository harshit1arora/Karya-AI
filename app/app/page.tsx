"use client";
import Link from "next/link";
import { ArrowRight, ClipboardList, MapPin, Mic, ChevronRight } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { getPack } from "@/lib/taskpack";
export default function Dashboard() {
  const { tasks, activeTaskId, setActiveTask, booted } = useAppStore();
  const open = tasks.filter(t=>!["Reviewed","Expert Review"].includes(t.state));
  const next = open.find(t=>t.id===activeTaskId) || open[0];
  const step = next && getPack(next.packId).steps.find(s=>s.id===next.currentStepId);
  return <div className="desk"><h1>My workspace</h1><p className="desk-sub">Your tasks and where to pick up next.</p>
  {next && <section className="current-job"><div><div className="job-label"><span/> Current task</div><h2>{next.title}</h2><p><MapPin size={16}/>{next.site}</p><Link className="worker-button" href="/app/copilot" onClick={()=>setActiveTask(next.id)}><Mic size={17}/> {next.state==="Assigned"?"Start task":"Continue task"} <ArrowRight size={17}/></Link></div>
  <div className="step-panel"><ClipboardList size={25}/><small>Current step</small><strong>{step?.title || "Open checklist"}</strong><div className="step-track">{getPack(next.packId).steps.map(s=><span key={s.id} data-active={s.id===next.currentStepId}/>)}</div></div></section>}
  <section className="task-list"><header><h2>My tasks</h2><Link href="/app/tasks">View all <ArrowRight size={15}/></Link></header>{!tasks.length&&<p>{booted?"You have no assigned tasks.":"Loading tasks…"}</p>}{tasks.map(task=><Link className="task-row" key={task.id} href={["Reviewed","Expert Review"].includes(task.state)?"/app/dossiers/"+task.id:"/app/copilot"} onClick={()=>setActiveTask(task.id)}><span className="task-icon"><ClipboardList size={20}/></span><div><strong>{task.title}</strong><small>{task.code} · {task.site}</small></div><span className="task-state">{task.state}</span><ChevronRight size={18}/></Link>)}</section></div>;
}
