"use client";
import type {Task} from "@/lib/types";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ClipboardList, Mic, UserRound, Settings, LogOut, FlaskConical, History } from "lucide-react";
import { Brand } from "@/components/Brand";
import { useAppStore } from "@/store/useAppStore";
import type {Profile} from "@/lib/worker-profile";
const languages={English:"en-IN",Hindi:"hi-IN",Tamil:"ta-IN",Telugu:"te-IN",Bengali:"bn-IN",Marathi:"mr-IN",Gujarati:"gu-IN",Kannada:"kn-IN",Malayalam:"ml-IN",Punjabi:"pa-IN"} as const;
export function AppShell({children,name,profile,id,reviewer}:{reviewer:boolean;children:React.ReactNode;name:string;profile:Profile;id:string}){
 const path=usePathname();
 useEffect(()=>{
   const key="karya-profile-applied-"+id;
   const version=JSON.stringify([profile.language,profile.input]);
   if(localStorage.getItem(key)===version)return;
   useAppStore.getState().setVoice({lang:languages[profile.language as keyof typeof languages],voiceFirst:profile.input==="Speak a note"});
   localStorage.setItem(key,version);
 },[id,profile]);
 const booted=useAppStore(s=>s.booted);
 useEffect(()=>{
   if(!booted)return;
   let stopped=false,loading=false;
   async function sync(){
     if(loading||document.hidden)return;
     loading=true;
     try{
       const r=await fetch("/api/reports",{cache:"no-store"});if(!r.ok)return;
       const rows:{task:Task}[]=await r.json();if(stopped)return;
       useAppStore.setState(s=>{
         const tasks=s.tasks.slice();let changed=false;
         for(const {task} of rows){
           const i=tasks.findIndex(t=>t.id===task.id);
           if(i<0){tasks.push(task);changed=true;}
           else if(tasks[i].sharedVersion!==task.sharedVersion && (!tasks[i].sharedVersion || tasks[i].updatedAt<=task.updatedAt)){tasks[i]=task;changed=true;}
         }
         return changed?{tasks}:s;
       });
     }catch{}finally{loading=false;}
   }
   void sync();const timer=setInterval(sync,12000);window.addEventListener("focus",sync);
   return ()=>{stopped=true;clearInterval(timer);window.removeEventListener("focus",sync);};
 },[booted,id,path]);
 const pages=[{href:"/app",label:"Home",icon:Home},{href:"/app/tasks",label:"Tasks",icon:ClipboardList},{href:"/app/copilot",label:"Checklist",icon:Mic},{href:"/app/evaluation",label:"Voice lab",icon:FlaskConical},{href:"/app/audit",label:"Audit trail",icon:History},{href:"/app/profile",label:"Profile",icon:UserRound},{href:"/app/settings",label:"Settings",icon:Settings}];
 return <div className="worker-layout"><aside className="worker-side"><Link className="side-brand" href="/app"><Brand/></Link><Link className="side-person" href="/app/profile"><span>{name.slice(0,1)}</span><strong>{name}</strong></Link><nav aria-label="Worker pages">{reviewer&&<Link href="/app/review">Review inbox</Link>}{pages.map(({href,label,icon:Icon})=><Link key={href} href={href} aria-current={path===href?"page":undefined}><Icon size={19}/>{label}</Link>)}</nav><form method="post" action="/api/logout"><button><LogOut size={17}/>Log out</button></form></aside><main className="worker-content">{children}</main></div>;
}
