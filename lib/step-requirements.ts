import {getPack} from "./taskpack";
import type {Task,StepSpec} from "./types";
export function requirements(task:Task,step:StepSpec){
 const pack=getPack(task.packId);
 const fields=pack.fields.filter(f=>step.fieldIds.includes(f.id)&&f.required).map(f=>{
   const v=task.fields[f.id];
   return {label:f.label,done:v?.value!=null && String(v.value).trim()!=="" && !["missing","unreadable"].includes(v.state)};
 });
 const evidence=step.evidenceRequired.map(r=>{
   const word=r.label.toLowerCase().split(/[ /]/)[0];
   const matches=task.evidence.filter(e=>e.stepId===step.id && e.type===r.type && !e.supersededBy && e.quality==="good" && (e.label.toLowerCase().split(/[ /]/)[0]===word|| (e.label==="Uploaded photograph" && step.evidenceRequired.length===1)));
   return {label:r.label,done:matches.length>=r.min};
 });
 const conflicts=step.id==="S7" ? task.conflicts.filter(c=>!c.resolved).map(c=>({label:"Resolve the conflicting readings",done:false})): [];
 return [...fields,...evidence,...conflicts];
}
