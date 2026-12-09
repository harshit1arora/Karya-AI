"use client";
import { useEffect, useState } from "react";
import { AudioLines, Check, Pause, Play } from "lucide-react";
const notes = [
 ["Motor ka temperature seventy-eight degrees hai.","Motor temperature","78 °C"],
 ["Supply voltage four hundred twelve volts hai.","Supply voltage","412 V"],
 ["Meter pe sixteen hundred twenty hours dikh rahe hain.","Run time","1,620 h"],
];
export function LiveFieldNote(){
 const [index, select]=useState(0);
 const [count, reveal]=useState(1);
 const [paused,pause]=useState(false);
 const words=notes[index][0].split(" ");
 const complete=count>=words.length;
 useEffect(()=>{
   const preference=matchMedia("(prefers-reduced-motion: reduce)");
   function apply(){if(preference.matches){pause(true);reveal(100);}}
   apply();preference.addEventListener("change",apply);
   return ()=>preference.removeEventListener("change",apply);
 },[]);
 useEffect(()=>{
   if(paused)return;
   const timer=setTimeout(()=>{if(complete){select(i=>(i+1)%notes.length);reveal(1);}else reveal(n=>n+1);},complete?2600:340);
   return ()=>clearTimeout(timer);
 },[index,count,paused,complete]);
 return <aside className="voice-demo field-live" data-speaking={!complete&&!paused} aria-label="Animated field note example"><div className="demo-label"><AudioLines size={17}/> Field note <span>Example</span><button aria-label={paused?"Play example":"Pause example"} onClick={()=>pause(!paused)}>{paused?<Play size={16}/>:<Pause size={16}/>}</button></div>
 <div className="demo-wave" aria-hidden>{Array.from({length:48},(_,i)=><i key={i} style={{height:12+Math.abs(Math.sin(i*2.1)*Math.cos(i*.14))*65,animationDelay:(i%9)*-.09+"s",animationDuration:(.4+(i%5)*.12)+"s"}}/>)}</div><small>Worker transcript</small><blockquote>{words.slice(0,count).join(" ")}</blockquote><footer><Check size={15}/>{complete?notes[index][1]:"Transcribing…"}<b>{complete?notes[index][2]:""}</b></footer></aside>;
}
