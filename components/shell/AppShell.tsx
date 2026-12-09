"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ClipboardList, Mic, UserRound, Settings, LogOut } from "lucide-react";
import { Brand } from "@/components/Brand";
import { useAppStore } from "@/store/useAppStore";
import type {Profile} from "@/lib/worker-profile";
const languages={English:"en-IN",Hindi:"hi-IN",Tamil:"ta-IN",Telugu:"te-IN"} as const;
export function AppShell({children,name,profile,id}:{children:React.ReactNode;name:string;profile:Profile;id:string}){
 const path=usePathname();
 useEffect(()=>{
   const key="karya-profile-applied-"+id;
   const version=JSON.stringify([profile.language,profile.input]);
   if(localStorage.getItem(key)===version)return;
   useAppStore.getState().setVoice({lang:languages[profile.language as keyof typeof languages],voiceFirst:profile.input==="Speak a note"});
   localStorage.setItem(key,version);
 },[id,profile]);
 const pages=[{href:"/app",label:"Home",icon:Home},{href:"/app/tasks",label:"Tasks",icon:ClipboardList},{href:"/app/copilot",label:"Checklist",icon:Mic},{href:"/app/profile",label:"Profile",icon:UserRound},{href:"/app/settings",label:"Settings",icon:Settings}];
 return <div className="worker-layout"><aside className="worker-side"><Link className="side-brand" href="/app"><Brand/></Link><Link className="side-person" href="/app/profile"><span>{name.slice(0,1)}</span><strong>{name}</strong></Link><nav aria-label="Worker pages">{pages.map(({href,label,icon:Icon})=><Link key={href} href={href} aria-current={path===href?"page":undefined}><Icon size={19}/>{label}</Link>)}</nav><form method="post" action="/api/logout"><button><LogOut size={17}/>Log out</button></form></aside><main className="worker-content">{children}</main></div>;
}
