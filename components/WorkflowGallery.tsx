import { AudioLines, Camera, Check, ClipboardList, FileCheck2, ScanLine } from "lucide-react";

const stages = [
  {icon:ClipboardList,title:"Open the checklist",caption:"Motor inspection"},
  {icon:AudioLines,title:"Speak a reading",caption:"78 °C"},
  {icon:Camera,title:"Capture evidence",caption:"Gauge photo"},
  {icon:FileCheck2,title:"Send for review",caption:"Inspection dossier"}
];
export function WorkflowGallery(){
 return <>
 <section id="workflow" className="product-section"><small className="section-label">How it works</small><h2>From site visit to sign-off.</h2>
 <div className="journey"><svg className="journey-line" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true"><path d="M-30 345 H90 Q115 345 140 315 L320 112 Q338 92 360 106 L576 238 Q604 256 625 231 L806 56 Q827 35 855 35 H1040"/></svg>
 <ol>{stages.map(({icon:Icon,title,caption},i)=><li key={title}><div className="mini-sheet"><Icon size={30}/><div className={"sheet-art art-"+i} aria-hidden="true">{i===0?<><Check/><i/><Check/><i/></>:i===1?Array.from({length:18},(_,j)=><i key={j} style={{height:8+Math.abs(Math.sin(j*2)*30)}}/>):i===2?<ScanLine/>:<><FileCheck2/><i/></>}</div><small>{caption}</small></div><h3>{title}</h3></li>)}</ol></div></section>
 <section id="features" className="feature-band"><div className="product-section"><small className="section-label">Inside the copilot</small><h2>One reading. Its evidence.</h2><div className="evidence-board"><div className="capture-photo" role="img" aria-label="Close-up of electronics fieldwork"><span><Camera size={15}/> Field capture</span></div><div className="reading-stack"><div className="signal-note"><AudioLines/> Spoken observation</div><div className="reading-slip"><small>Motor temperature</small><strong>78 <em>°C</em></strong><span><Check size={16}/> Linked to field note</span></div><div className="review-slip"><FileCheck2/> Ready for expert review</div></div></div></div></section></>;
}
