"use client";
import {useEffect,useState} from "react";
import type {Task} from "@/lib/types";
import {getPack} from "@/lib/taskpack";
type Row={owner:string;worker:string;version:string;task:Task};
export function ReviewInbox(){
 const [rows,setRows]=useState<Row[]>([]),[message,status]=useState("Loading reports…"),[busy,setBusy]=useState(false);
 async function refresh(){try{const r=await fetch("/api/reports?queue=1",{cache:"no-store"});if(!r.ok)throw Error();setRows(await r.json());status("");}catch{status("Could not load reports. Try refreshing.");}}
 useEffect(()=>{void refresh();},[]);
 async function decide(row:Row,form:HTMLFormElement,action:string){
   const data=new FormData(form);
   if(action==="return"&&!String(data.get("note")||"").trim()){status("Describe the change the worker needs to make.");return;}
   setBusy(true);
   try{const r=await fetch("/api/reports",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({owner:row.owner,id:row.task.id,version:row.version,action,note:data.get("note"),stepId:data.get("step")})});if(!r.ok)throw Error();await refresh();status(action==="approve"?"Report approved.":"Change request saved.");}catch{status("Decision could not be saved. Refresh the queue and try again.");}finally{setBusy(false);}
 }
 return <main className="worker-report"><h1>Review inbox</h1><button onClick={refresh}>Refresh queue</button><p role="status">{message}</p>{!message&&!rows.some(r=>r.task.state==="Expert Review")&&<p>No reports waiting for review.</p>}{rows.filter(r=>r.task.state==="Expert Review").map(row=><section key={row.owner+row.task.id}><small>{row.worker} · {row.task.site}</small><h2>{row.task.title}</h2><details><summary>Observations and evidence</summary>{getPack(row.task.packId).fields.map(f=><p key={f.id}>{f.label}: {String(row.task.fields[f.id]?.value??"Missing")} {f.unit}</p>)}{row.task.evidence.filter(e=>!e.supersededBy).map(e=><details key={e.id}><summary>{e.label} · {e.quality}</summary>{e.dataUrl?.startsWith("data:image/")&&<img src={e.dataUrl} alt={e.label}/>}<p>{e.transcript||e.notes}</p></details>)}{row.task.conflicts.filter(c=>!c.resolved).map(c=><p key={c.id}>Conflicting readings: {c.fieldId}</p>)}</details><form onSubmit={e=>{e.preventDefault();void decide(row,e.currentTarget,(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")||"");}}><label>Step to correct <select name="step">{getPack(row.task.packId).steps.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label><label>Reviewer note <textarea name="note" maxLength={2000}/></label><button disabled={busy} value="return">Request changes</button> <button className="worker-button" disabled={busy} value="approve">Approve report</button></form></section>)}</main>;
}
