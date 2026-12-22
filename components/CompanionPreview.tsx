"use client";
import {useState} from "react";
import {AudioLines, ArrowLeftRight} from "lucide-react";

import "./companion-preview.css";


export function CompanionPreview(){
 const [arin, switchTo]=useState(false);
 const name=arin?"Arin":"Mira";
 return <aside className="companion-preview" aria-label="Sample doctor conversation">
 <div className="portrait-stage">

 <img src={"/studio/"+name+".webp"} alt={name+" in a doctor's coat"} width={480} height={480}/>
 <button onClick={()=>switchTo(!arin)} aria-label={"Show "+(arin?"Mira":"Arin")+" instead"}><ArrowLeftRight size={16}/>Meet {arin?"Mira":"Arin"}</button>
 </div>
 <div className="dialogue" aria-live="polite">
 <div><AudioLines size={17}/>{name} · Example
 <span aria-hidden>{Array.from({length:24},(_,i)=><i key={i} style={{height:Math.round(5+Math.abs(Math.sin(i*1.8))*15), animationDelay:(-i*.16).toFixed(2)+"s"}}/>)}</span></div>
 <p>{arin?"What would you like the reviewer to check?":"When did the problem start?"}</p>
 <small>{arin?"Please check the change in the photo.":"Do din pehle, around noon."}</small>
 </div></aside>
}
