"use client";
import { useRef, useEffect, useState } from "react";
import Script from "next/script";
type Identity = {
 initialize(options: Record<string,string>): void;
 renderButton(element: HTMLElement, options: Record<string,string|number>): void;
};
export function GoogleSignIn({id}: {id: string}) {
 const target = useRef<HTMLDivElement>(null);
 const [ready, setReady] = useState(false);
 const [failed, setFailed] = useState(false);
 useEffect(()=>{
   const identity=(window as Window & {google?:{accounts:{id:Identity}}}).google?.accounts.id;
   if (!ready || !identity || !target.current) return;
   identity.initialize({client_id:id,ux_mode:"redirect",login_uri:location.origin+"/api/google"});
   identity.renderButton(target.current,{type:"standard",shape:"pill",text:"continue_with",size:"large",theme:"outline",width:Math.min(400,target.current.clientWidth)});
 },[ready,id]);
 return <div style={{marginBottom:20}}><Script src="https://accounts.google.com/gsi/client" onReady={()=>setReady(true)} onError={()=>setFailed(true)}/><div ref={target}/>{failed&&<small>Google could not load. Refresh the page or use your email below.</small>}</div>;
}
