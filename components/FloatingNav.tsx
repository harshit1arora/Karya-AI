"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Moon, Sun } from "lucide-react";
import { Brand } from "./Brand";
import { useAppStore } from "@/store/useAppStore";
import { NAV } from "@/lib/nav";
import { t } from "@/lib/i18n";

const sections = [["#preview","Preview"],["#workflow","How it works"],["#features","Features"],["#faq","FAQ"]];
export function FloatingNav({worker}: {worker?:string}) {
 const pathname = usePathname();
 const menu = useRef<HTMLDetailsElement>(null);
 const theme = useAppStore(s=>s.theme);
 const setTheme = useAppStore(s=>s.setTheme);
 const lang = useAppStore(s=>s.voice.lang);
 useEffect(()=>{
   const close = (event: PointerEvent)=>{if (!menu.current?.contains(event.target as Node)) menu.current?.removeAttribute("open");};
   document.addEventListener("pointerdown",close);
   return ()=>document.removeEventListener("pointerdown",close);
 },[]);
 const main = worker ? [["/app","Home"],["/app/tasks","Tasks"],["/app/copilot","Copilot"]] : sections;
 return <header className="float-wrap no-print"><nav className={worker?"float-nav":"float-nav landing-nav"} aria-label={worker?"Workspace":"Main navigation"}><Link href={worker?"/app":"/"} className="float-brand"><Brand/></Link><div className="float-links">{main.map(([href,label])=><Link key={href} href={href} aria-current={pathname===href?"page":undefined}>{label}</Link>)}</div><div className="float-controls"><button type="button" className="mode-toggle" title={theme==="dark"?"Use light mode":"Use dark mode"} aria-label={theme==="dark"?"Use light mode":"Use dark mode"} onClick={()=>setTheme(theme==="dark"?"light":"dark")}>{theme==="dark"?<Sun size={18}/>:<Moon size={18}/>}</button>
 {worker&&<details ref={menu} onKeyDown={e=>{if(e.key==="Escape"){menu.current?.removeAttribute("open");menu.current?.querySelector("summary")?.focus();}}}><summary>Menu <ChevronDown size={14}/></summary><div className="float-menu" onClick={e=>{if((e.target as Element).closest("a")) menu.current?.removeAttribute("open");}}>{worker?<><strong>{worker}</strong>{NAV.filter(n=>["/app","/app/tasks","/app/copilot","/app/settings"].includes(n.href)).map(({href,key,icon:Icon})=><Link key={href} href={href}><Icon size={16}/>{t(key,lang)}</Link>)}<form method="post" action="/api/logout"><button><LogOut size={16}/>Log out</button></form></>:<>{sections.map(([href,label])=><a key={href} href={href}>{label}</a>)}<Link href="/login?mode=signup">Create account</Link></>}</div></details>}{!worker&&<Link href="/login" className="nav-login">Log in</Link>}{!worker&&<Link className="signup-link" href="/login?mode=signup">Sign up</Link>}</div></nav></header>;
}
