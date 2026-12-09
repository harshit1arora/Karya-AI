"use client";
import { useEffect } from "react";
import { FloatingNav } from "@/components/FloatingNav";
import { useAppStore } from "@/store/useAppStore";
import type {Profile} from "@/lib/worker-profile";
const languages={English:"en-IN",Hindi:"hi-IN",Tamil:"ta-IN",Telugu:"te-IN"} as const;
export function AppShell({children,name,profile,id}:{children:React.ReactNode;name:string;profile:Profile;id:string}){
 useEffect(()=>{
   const key="karya-profile-applied-"+id;
   if(localStorage.getItem(key))return;
   useAppStore.getState().setVoice({lang:languages[profile.language as keyof typeof languages],voiceFirst:profile.input==="Speak a note"});
   localStorage.setItem(key,"1");
 },[id,profile]);
 return <><FloatingNav worker={name}/><main className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-8">{children}</main></>;
}
