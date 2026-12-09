"use client";
import { useState } from "react";
import { AudioLines, BookOpen, Camera, Check, FileCheck2, MessageSquare, ScanLine, TriangleAlert } from "lucide-react";
const checks = [
 {label:"Conflicting readings",icon:AudioLines,left:"Voice note",value:"78 °C",right:"Logbook",other:"68 °C",action:"Check both sources and confirm the reading."},
 {label:"Unclear photo",icon:Camera,left:"Gauge photo",value:"Blurred",right:"Dial markings",other:"Unreadable",action:"Retake the photo with the dial in focus."},
 {label:"Missing reading",icon:ScanLine,left:"Required field",value:"Voltage",right:"Recorded value",other:"Missing",action:"Record the voltage before submitting the checklist."}
];
export function ReviewExamples(){
 const [selected,select]=useState(0);
 const item=checks[selected];
 return <>
 <section className="product-section check-studio"><div><small className="section-label">Field checks</small><h2>Catch a gap while you’re on site.</h2><p>Choose a sample issue to see what the worker checks next.</p><div className="check-options">{checks.map(({label,icon:Icon},i)=><button key={label} aria-pressed={selected===i} onClick={()=>select(i)}><Icon size={17}/>{label}</button>)}</div></div>
 <div className="check-console" aria-live="polite"><div className="case-caption"><TriangleAlert size={16}/> Sample issue</div><div className="source-pair"><div><item.icon/><small>{item.left}</small><strong>{item.value}</strong></div><div><BookOpen/><small>{item.right}</small><strong>{item.other}</strong></div></div><p><MessageSquare size={18}/>{item.action}</p></div></section>
 <section className="handoff-band"><div className="product-section handoff"><div className="dossier-paper"><header><FileCheck2/><small>Sample inspection dossier</small></header><h3>Motor inspection</h3><div><span>Observation</span><b>Unusual motor noise</b></div><div><span>Evidence</span><b>Voice note + gauge photo</b></div><footer><span/> Awaiting expert review</footer></div><article><small className="section-label">Expert handoff</small><h2>Show the reviewer what needs a decision.</h2><p>A worker can record the noise and the gauge reading. The reviewer sees the observations together and decides whether to sign off or request another check.</p><div className="review-actions"><span><Check size={16}/> Sign off</span><span><MessageSquare size={16}/> Request a check</span></div></article></div></section></>;
}
