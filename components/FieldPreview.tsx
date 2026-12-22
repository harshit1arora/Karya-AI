"use client";
import { useState } from "react";
import { ArrowRight, Check, Mic, Camera, ClipboardCheck } from "lucide-react";
const samples = [
 {label:"Field note",icon:Mic,title:"Motor inspection",source:"Spoken observation",observation:"“Motor ka temperature seventy-eight degrees hai.”",result:"Motor temperature",value:"78 °C"},
 {label:"Photo check",icon:Camera,title:"Gauge capture",source:"Photo quality check",observation:"The gauge markings are blurred. Take another photo with the dial in focus.",result:"Evidence status",value:"Retake requested"},
 {label:"Review",icon:ClipboardCheck,title:"Expert handoff",source:"Unresolved question",observation:"The logbook and the spoken reading disagree. A reviewer can inspect both sources.",result:"Review status",value:"Awaiting review"}
];
export function FieldPreview(){
 const [index,choose]=useState(0);
 const sample=samples[index];
 return <section id="preview" className="product-section preview-section"><div><small className="section-label">Example · Field inspection</small><h2>See how a note becomes evidence.</h2><p>Explore a sample inspection from the first field note to expert review.</p><div className="preview-controls">{samples.map(({label,icon:Icon},i)=><button key={label} aria-pressed={i===index} onClick={()=>choose(i)}><Icon size={16}/>{label}</button>)}</div></div><article className="sample-record" aria-live="polite"><small className="section-label">Sample task · KA-1042</small><h3>{sample.title}</h3><div className="sample-note"><small>{sample.source}</small><p>{sample.observation}</p></div><footer><Check size={16}/>{sample.result}<strong>{sample.value}</strong></footer></article></section>;
}
