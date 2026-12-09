"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/Brand";
import { FloatingNav } from "@/components/FloatingNav";
import { NAV } from "@/lib/nav";
const labels=["Overview","My tasks","Voice copilot","Evidence","Validation","Dossiers","Expert review","Evaluation","Audit history","Settings"];
export function AppShell({ children, name }: { children: React.ReactNode; name: string }) {
 const path=usePathname();
 const [query,search]=useState("");
 return <div className="operations"><aside className="ops-rail"><Link href="/app"><Brand/></Link><small>WORKSPACE</small>{NAV.map(({href,icon:Icon},i)=><Link key={href} aria-current={path===href?"page":undefined} href={href}><Icon size={17}/>{labels[i]}</Link>)}<form action="/api/logout" method="post"><button>Log out</button></form></aside><div className="ops-body"><FloatingNav worker={name}/><main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-8"><div className="jump"><input type="search" aria-label="Find workspace page" placeholder="Search workspace pages…" value={query} onChange={e=>search(e.target.value)}/>{query&&<div>{NAV.filter((_,i)=>labels[i].toLowerCase().includes(query.toLowerCase())).length===0&&<p>No matching pages</p>}{NAV.map(({href},i)=>labels[i].toLowerCase().includes(query.toLowerCase())&&<Link href={href} key={href} onClick={()=>search("")}>{labels[i]}</Link>)}</div>}</div>{children}</main></div></div>;
}
